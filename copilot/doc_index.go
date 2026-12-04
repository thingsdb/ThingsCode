package copilot

import (
	"embed"
	"fmt"
	"io/fs"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"unicode"
)

//go:embed docs
var embeddedDocs embed.FS

type DocSearchHit struct {
	Path       string   `json:"path"`
	Breadcrumb string   `json:"breadcrumb"`
	Heading    string   `json:"heading"`
	Content    string   `json:"content"`
	Score      int      `json:"score"`
	Subpages   []string `json:"subpages,omitempty"`
}

type DocChunk struct {
	Path        string
	Breadcrumb  string
	Heading     string
	Content     string
	titleTokens map[string]bool
	bodyTokens  map[string]int
}

type DocIndex struct {
	chunks      []DocChunk
	dirChildren map[string][]string // e.g. "collection-api/mod_enum" -> ["collection-api/mod_enum/add.md", ...]
}

var (
	docIndexOnce sync.Once
	globalIndex  *DocIndex
)

var actionSynonyms = map[string][]string{
	"add": {"create", "new"},
	"mod": {"modify", "update", "change", "edit", "alter"},
	"del": {"delete", "remove", "drop"},
	"ren": {"rename"},
	"def": {"default", "set-default"},
	"nro": {"not-read-only"},
	"wpo": {"wrap-only"},
	"all": {"all-instances"},
}

func GetDocIndex() *DocIndex {
	docIndexOnce.Do(func() {
		globalIndex = buildDocIndex()
	})
	return globalIndex
}

func buildDocIndex() *DocIndex {
	var chunks []DocChunk
	dirChildren := make(map[string][]string)

	_ = fs.WalkDir(embeddedDocs, "docs", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(strings.ToLower(path), ".md") {
			return nil
		}
		raw, err := embeddedDocs.ReadFile(path)
		if err != nil {
			return nil
		}

		cleanPath := strings.TrimPrefix(path, "docs/")
		base := filepath.Base(cleanPath)
		dir := filepath.Dir(cleanPath)
		if dir != "." && base != "_index.md" && base != "index.md" {
			dirChildren[dir] = append(dirChildren[dir], cleanPath)
		}

		fileChunks := parseMarkdownChunks(path, string(raw))
		chunks = append(chunks, fileChunks...)
		return nil
	})

	for dir := range dirChildren {
		sort.Strings(dirChildren[dir])
	}

	return &DocIndex{
		chunks:      chunks,
		dirChildren: dirChildren,
	}
}

func parseMarkdownChunks(path, raw string) []DocChunk {
	raw = normalizeHugoShortcodes(raw)
	lines := strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n")

	// Extract frontmatter title if present, then skip YAML block
	startIdx := 0
	var frontmatterTitle string
	if len(lines) > 0 && strings.TrimSpace(lines[0]) == "---" {
		for i := 1; i < len(lines); i++ {
			trimmed := strings.TrimSpace(lines[i])
			if trimmed == "---" {
				startIdx = i + 1
				break
			}
			if strings.HasPrefix(strings.ToLower(trimmed), "title:") {
				val := strings.TrimSpace(trimmed[len("title:"):])
				frontmatterTitle = strings.Trim(val, `"'`)
			}
		}
	}

	// Derive clean slug from path (e.g. docs/data-types/enum/_index.md -> data-types/enum)
	cleanPath := strings.TrimPrefix(path, "docs/")
	slug := strings.TrimSuffix(cleanPath, filepath.Ext(cleanPath))
	slug = strings.TrimSuffix(slug, "/_index")
	slug = strings.TrimSuffix(slug, "/index")
	if slug == "_index" || slug == "index" {
		slug = "overview"
	}

	pageTitle := slug
	if frontmatterTitle != "" {
		pageTitle = frontmatterTitle
	}

	var (
		chunks       []DocChunk
		headings     = make([]string, 7) // H1..H6
		currentTitle = pageTitle
		buf          []string
		bufLen       int
		inFence      bool
		fenceMarker  string
	)

	flush := func() {
		body := strings.TrimSpace(strings.Join(buf, "\n"))
		buf = nil
		bufLen = 0
		if body == "" {
			return
		}

		baseLabel := slug
		if frontmatterTitle != "" && !strings.EqualFold(frontmatterTitle, filepath.Base(slug)) {
			baseLabel = fmt.Sprintf("%s (%s)", slug, frontmatterTitle)
		}

		var trail []string
		for level := 1; level <= 6; level++ {
			if headings[level] != "" {
				if level == 1 && strings.EqualFold(headings[level], frontmatterTitle) {
					continue
				}
				trail = append(trail, headings[level])
			}
		}
		breadcrumb := baseLabel
		if len(trail) > 0 {
			breadcrumb = baseLabel + " > " + strings.Join(trail, " > ")
		}

		for _, part := range splitOversized(body, 2200) {
			chunks = append(chunks, newDocChunk(cleanPath, breadcrumb, currentTitle, part))
		}
	}

	for i := startIdx; i < len(lines); i++ {
		line := lines[i]
		trimmed := strings.TrimSpace(line)

		// Track ``` or ~~~ code fences so # comments inside code don't split sections
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			marker := trimmed[:3]
			if !inFence {
				inFence = true
				fenceMarker = marker
				// Strip metadata tags like ```thingsdb,json_response -> ```thingsdb
				if commaIdx := strings.Index(line, ","); commaIdx > 0 {
					line = line[:commaIdx]
				}
			} else if marker == fenceMarker {
				inFence = false
				fenceMarker = ""
			}
			buf = append(buf, line)
			bufLen += len(line) + 1
			continue
		}

		if !inFence && strings.HasPrefix(trimmed, "#") {
			level := 0
			for level < len(trimmed) && trimmed[level] == '#' {
				level++
			}
			if level >= 1 && level <= 6 && (len(trimmed) == level || trimmed[level] == ' ') {
				title := strings.TrimSpace(trimmed[level:])
				if idx := strings.Index(title, "{#"); idx > 0 {
					title = strings.TrimSpace(title[:idx])
				}

				// Keep small pages (like mod_enum/add.md) together as one chunk:
				// only split on H1/H2, or on H3+ once the current buffer is >= 1400 chars.
				if level <= 2 || bufLen >= 1400 {
					flush()
					headings[level] = title
					for clear := level + 1; clear <= 6; clear++ {
						headings[clear] = ""
					}
					currentTitle = title
				} else {
					buf = append(buf, line)
					bufLen += len(line) + 1
				}
				continue
			}
		}

		buf = append(buf, line)
		bufLen += len(line) + 1
	}
	flush()

	return chunks
}

func newDocChunk(path, breadcrumb, heading, content string) DocChunk {
	titleTokens := make(map[string]bool)
	for _, tok := range tokenize(path + " " + breadcrumb) {
		titleTokens[tok] = true
	}

	baseName := strings.TrimSuffix(filepath.Base(path), filepath.Ext(path))
	if syns, ok := actionSynonyms[strings.ToLower(baseName)]; ok {
		for _, s := range syns {
			titleTokens[s] = true
		}
	}

	bodyTokens := make(map[string]int)
	for _, tok := range tokenize(content) {
		bodyTokens[tok]++
	}

	return DocChunk{
		Path:        path,
		Breadcrumb:  breadcrumb,
		Heading:     heading,
		Content:     content,
		titleTokens: titleTokens,
		bodyTokens:  bodyTokens,
	}
}

// splitOversized splits long sections at blank lines without breaking inside code fences.
func splitOversized(text string, maxChars int) []string {
	if len(text) <= maxChars {
		return []string{text}
	}

	lines := strings.Split(text, "\n")
	var parts []string
	var cur []string
	curLen := 0
	inFence := false

	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "```") || strings.HasPrefix(trimmed, "~~~") {
			inFence = !inFence
		}

		if !inFence && trimmed == "" && curLen >= maxChars/2 {
			parts = append(parts, strings.TrimSpace(strings.Join(cur, "\n")))
			cur = nil
			curLen = 0
			continue
		}

		cur = append(cur, line)
		curLen += len(line) + 1
	}

	if len(cur) > 0 {
		parts = append(parts, strings.TrimSpace(strings.Join(cur, "\n")))
	}
	return parts
}

var noticeBlockRe = regexp.MustCompile(`(?is)\{\{[<%]\s*notice\s+([a-zA-Z0-9_-]+)\s*[>%]\}\}\s*(.*?)\s*\{\{[<%]\s*/notice\s*[>%]\}\}`)

func normalizeHugoShortcodes(raw string) string {
	return noticeBlockRe.ReplaceAllStringFunc(raw, func(match string) string {
		sub := noticeBlockRe.FindStringSubmatch(match)
		if len(sub) < 3 {
			return match
		}
		kind := strings.ToLower(strings.TrimSpace(sub[1]))
		label := strings.ToUpper(kind[:1]) + kind[1:]
		body := strings.TrimSpace(sub[2])

		lines := strings.Split(body, "\n")
		var out strings.Builder
		fmt.Fprintf(&out, "\n> **%s:** ", label)
		for i, line := range lines {
			trimmed := strings.TrimSpace(line)
			if i == 0 {
				out.WriteString(trimmed)
			} else if trimmed == "" {
				out.WriteString("\n>")
			} else {
				out.WriteString("\n> ")
				out.WriteString(trimmed)
			}
		}
		out.WriteString("\n\n")
		return out.String()
	})
}

// tokenize splits text into lowercase alphanumeric+underscore tokens
// (preserving ThingsDB snake_case names).
func tokenize(s string) []string {
	s = strings.ToLower(s)
	var tokens []string
	var cur strings.Builder

	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_' {
			cur.WriteRune(r)
		} else if cur.Len() > 0 {
			tok := cur.String()
			if len(tok) >= 2 {
				tokens = append(tokens, tok)
			}
			cur.Reset()
		}
	}
	if cur.Len() > 0 {
		tok := cur.String()
		if len(tok) >= 2 {
			tokens = append(tokens, tok)
		}
	}
	return tokens
}

func (idx *DocIndex) SearchHits(query string, limit int) []DocSearchHit {
	if limit <= 0 {
		limit = 5
	}
	qLower := strings.ToLower(strings.TrimSpace(query))
	qTokens := tokenize(qLower)
	if len(qTokens) == 0 {
		return []DocSearchHit{}
	}

	type scoredChunk struct {
		chunk DocChunk
		score int
	}

	var matches []scoredChunk
	for _, c := range idx.chunks {
		score := 0
		matchedTokens := 0

		for _, tok := range qTokens {
			hit := false

			// Title token matching (exact -> prefix -> substring)
			if c.titleTokens[tok] {
				score += 10
				hit = true
			} else {
				bestTitleScore := 0
				for tTok := range c.titleTokens {
					if strings.HasPrefix(tTok, tok) {
						if bestTitleScore < 7 {
							bestTitleScore = 7
						}
					} else if len(tok) >= 3 && strings.Contains(tTok, tok) {
						if bestTitleScore < 4 {
							bestTitleScore = 4
						}
					}
				}
				if bestTitleScore > 0 {
					score += bestTitleScore
					hit = true
				}
			}

			// Body token matching (exact -> prefix -> substring)
			if tf, ok := c.bodyTokens[tok]; ok {
				if tf > 3 {
					tf = 3
				}
				score += tf * 2
				hit = true
			} else {
				bestBodyScore := 0
				for bTok := range c.bodyTokens {
					if strings.HasPrefix(bTok, tok) {
						if bestBodyScore < 2 {
							bestBodyScore = 2
						}
					} else if len(tok) >= 3 && strings.Contains(bTok, tok) {
						if bestBodyScore < 1 {
							bestBodyScore = 1
						}
					}
				}
				if bestBodyScore > 0 {
					score += bestBodyScore
					hit = true
				}
			}

			if hit {
				matchedTokens++
			}
		}

		if matchedTokens == 0 {
			continue
		}

		// Bonus if all query terms appear in the same chunk
		if matchedTokens == len(qTokens) && len(qTokens) > 1 {
			score += 6
		}
		// Exact phrase match bonus in heading or body
		if strings.Contains(strings.ToLower(c.Breadcrumb), qLower) {
			score += 12
		} else if strings.Contains(strings.ToLower(c.Content), qLower) {
			score += 6
		}

		// Boost primary page (_index.md or exact filename match) over nested subpages
		isIndexPage := strings.HasSuffix(c.Path, "/_index.md") || strings.HasSuffix(c.Path, "/index.md")
		baseSlug := strings.TrimSuffix(filepath.Base(c.Path), filepath.Ext(c.Path))
		if isIndexPage {
			parentSlug := filepath.Base(filepath.Dir(c.Path))
			if strings.EqualFold(parentSlug, qLower) {
				score += 12
			} else {
				score += 4
			}
		} else if strings.EqualFold(baseSlug, qLower) {
			score += 12
		}

		matches = append(matches, scoredChunk{chunk: c, score: score})
	}

	if len(matches) == 0 {
		return []DocSearchHit{}
	}

	sort.Slice(matches, func(i, j int) bool {
		if matches[i].score != matches[j].score {
			return matches[i].score > matches[j].score
		}
		return matches[i].chunk.Path < matches[j].chunk.Path
	})

	if len(matches) > limit {
		matches = matches[:limit]
	}

	hits := make([]DocSearchHit, 0, len(matches))
	for _, m := range matches {
		var subpages []string
		if strings.HasSuffix(m.chunk.Path, "/_index.md") {
			subpages = idx.dirChildren[filepath.Dir(m.chunk.Path)]
		}
		hits = append(hits, DocSearchHit{
			Path:       m.chunk.Path,
			Breadcrumb: m.chunk.Breadcrumb,
			Heading:    m.chunk.Heading,
			Content:    m.chunk.Content,
			Score:      m.score,
			Subpages:   subpages,
		})
	}
	return hits
}

func (idx *DocIndex) Search(query string, limit int) string {
	hits := idx.SearchHits(query, limit)
	if len(hits) == 0 {
		return fmt.Sprintf("No documentation matched %q.", query)
	}

	var out strings.Builder
	for i, h := range hits {
		if i > 0 {
			out.WriteString("\n---\n")
		}
		fmt.Fprintf(&out, "### [%s] %s\n%s\n", h.Path, h.Breadcrumb, h.Content)
		if len(h.Subpages) > 0 {
			fmt.Fprintf(&out, "\nSubpages in %s: %s\n", filepath.Dir(h.Path), strings.Join(h.Subpages, ", "))
		}
	}
	return out.String()
}
