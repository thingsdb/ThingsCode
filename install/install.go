package install

import (
	"fmt"
	"os"
	"path/filepath"
	"runtime"
)

func Install(iconData []byte) {
	switch runtime.GOOS {
	case "linux":
		installLinux(iconData)
	default:
		fmt.Fprintf(os.Stderr, "Install on operating system '%s' not supported\n", runtime.GOOS)
		os.Exit(1)
	}
	fmt.Println("ThingsCode successfully installed!")
	os.Exit(0)
}

func dirExists(path string) bool {
	if info, err := os.Stat(path); err == nil {
		return info.IsDir()
	}
	return false
}

func fileExists(path string) bool {
	if info, err := os.Stat(path); err == nil {
		return !info.IsDir()
	}
	return false
}

func copyBinFile(in, out string) error {
	i, e := os.Open(in)
	if e != nil {
		return e
	}
	defer func() {
		_ = i.Close()
	}()

	o, e := os.OpenFile(out, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0755)
	if e != nil {
		return e
	}
	defer func() {
		_ = o.Close()
	}()

	_, err := o.ReadFrom(i)
	return err
}

func installLinux(iconData []byte) {
	if os.Getuid() != 0 {
		fmt.Fprintf(os.Stderr, "Must be root. Try:\n\n  sudo %s -install\n", os.Args[0])
		os.Exit(1)
	}

	var binPath string
	if dirExists("/usr/local/bin") {
		binPath = "/usr/local/bin/ticode"
	} else if dirExists("/usr/bin") {
		binPath = "/usr/bin/ticode"
	} else {
		fmt.Fprintln(os.Stderr, "Could not find /usr/local/bin or /usr/bin")
		os.Exit(1)
	}

	if err := copyBinFile(os.Args[0], binPath); err != nil {
		fmt.Fprintf(os.Stderr, "Failed to create '%s': %s\n", binPath, err)
		os.Exit(1)
	}

	installDesktopEntry(binPath, iconData)
}

func installDesktopEntry(binPath string, iconData []byte) {
	appsDir := "/usr/share/applications"
	desktopPath := filepath.Join(appsDir, "thingscode.desktop")

	if !dirExists(appsDir) {
		return
	}

	iconPath := "utilities-terminal" // Fallback icon name if no icon data is provided
	if len(iconData) > 0 {
		iconDir := "/usr/share/icons/hicolor/scalable/apps"
		if err := os.MkdirAll(iconDir, 0755); err == nil {
			target := filepath.Join(iconDir, "thingscode.svg")
			if !fileExists(target) {
				if err := os.WriteFile(target, iconData, 0644); err == nil {
					iconPath = "thingscode"
				}
			} else {
				iconPath = "thingscode"
			}
		}
	}

	desktopEntry := fmt.Sprintf(`[Desktop Entry]
Name=ThingsCode
Comment=ThingsDB IDE
Exec=%s
Icon=%s
Terminal=false
Type=Application
Categories=Development;IDE;
StartupNotify=true
`, binPath, iconPath)

	if err := os.WriteFile(desktopPath, []byte(desktopEntry), 0644); err != nil {
		fmt.Fprintf(os.Stderr, "Warning: failed to create desktop entry '%s': %s\n", desktopPath, err)
	}
}
