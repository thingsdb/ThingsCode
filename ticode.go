package main

import (
	"context"
	"embed"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/thingsdb/ThingsCode/app"
	"github.com/thingsdb/ThingsCode/copilot"
	"github.com/thingsdb/ThingsCode/install"
)

//go:embed dist
var webContent embed.FS

func OpenAppWindow(url, profileDir string) (*exec.Cmd, error) {
	candidates := []string{
		"google-chrome",
		"chromium",
		"chromium-browser",
		"microsoft-edge",
		"brave-browser",
	}

	for _, bin := range candidates {
		if path, err := exec.LookPath(bin); err == nil {
			cmd := exec.Command(
				path,
				"--app="+url,
				"--start-maximized",
				"--user-data-dir="+profileDir,
			)
			if err := cmd.Start(); err != nil {
				return nil, err
			}
			return cmd, nil
		}
	}

	return nil, errors.New("no supported Chromium-based browser found in PATH")
}

func main() {
	homeDir, err := os.UserHomeDir()
	if err != nil {
		log.Fatalf("Failed to detect user home directory: %v", err)
	}

	defaultSettingsPath := filepath.Join(homeDir, ".config", "ThingsCode", "settings.json")
	settingsFilePtr := flag.String("settings-file", defaultSettingsPath, "Path to the settings JSON file")
	httpPortPtr := flag.Uint("port", 6213, "Specific port for the HTTP webserver")
	bindAll := flag.Bool("bind-all", false, "Bind to all network interfaces instead of just localhost")
	disableOpenBrowser := flag.Bool("disable-open-browser", false, "Disable opening ThingsCode automatically")
	cmdBrowser := flag.Bool("browser", false, "Open ThingsCode in your default browser instead of a dedicated window")
	cmdInstall := flag.Bool("install", false, "Install ThingsCode")
	cmdVersion := flag.Bool("version", false, "Print version and exit")

	// Parse arguments
	flag.Parse()

	if *cmdInstall {
		iconData, err := webContent.ReadFile("dist/images/logo_in_frame.svg")
		if err != nil {
			log.Printf("Failed to read icon data: %v\n", err)
		}
		install.Install(iconData)
		os.Exit(0)
	}

	if *cmdVersion {
		fmt.Printf("ThingsCode Version %s\n", app.Version)
		os.Exit(0)
	}

	if copilot.GetDocIndex() == nil {
		log.Fatal("Failed to initialize copilot docs index")
	}

	settingsFile := *settingsFilePtr

	settings := app.InitSettings(settingsFile)

	// This strips the "dist" prefix so files are served from root.
	webFS, err := fs.Sub(webContent, "dist")
	if err != nil {
		log.Fatal(err)
	}

	// Create a file server that serves from our embedded filesystem
	fileServer := http.FileServer(http.FS(webFS))

	// Serve static files at the root path
	http.Handle("/", fileServer)

	// Serve WebSockets
	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		app.ServeWs(w, r)
	})

	addr := fmt.Sprintf("localhost:%d", *httpPortPtr)
	if *bindAll {
		addr = fmt.Sprintf(":%d", *httpPortPtr)
	}

	server := &http.Server{
		Addr:    addr,
		Handler: nil,
	}
	shutdownChan := make(chan os.Signal, 1)
	signal.Notify(shutdownChan, os.Interrupt, syscall.SIGTERM)

	go func() {
		log.Printf("Server starting on :%d\n", *httpPortPtr)
		profileDir := filepath.Join(filepath.Dir(settingsFile), "browser-profile")
		url := fmt.Sprintf("http://localhost:%d/", *httpPortPtr)

		if !*disableOpenBrowser {
			go func() {
				if *cmdBrowser {
					_ = app.OpenUrl(url)
					return
				}

				cmd, err := OpenAppWindow(url, profileDir)
				if err != nil {
					log.Printf("Could not open dedicated window (%v). Falling back to default browser.\n", err)
					_ = app.OpenUrl(url)
					return
				}

				// Only runs when OpenAppWindow succeeded, close app on exit
				_ = cmd.Wait()
				log.Println("Desktop window closed.")
				shutdownChan <- os.Interrupt
			}()
		}

		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("Critical webserver listener crash: %v", err)
		}
	}()

	sig := <-shutdownChan
	log.Printf("Captured signal (%v). Shutdown...\n", sig)

	// Max 5 seconds to shutdown...
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		log.Printf("Server forced termination timeout error: %v\n", err)
	} else {
		log.Println("HTTP network listeners closed cleanly.")
	}

	settings.CleanTask(0)

	log.Println("ThingsCode successfully halted.")
}
