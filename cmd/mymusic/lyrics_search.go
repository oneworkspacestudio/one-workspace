package main

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/net/html"
)

type lyricsSearchLink struct {
	Title string `json:"title"`
	URL   string `json:"url"`
}

func isLyricsWebURL(input string) bool {
	normalized := strings.ToLower(input)
	return strings.IndexFunc(input, unicode.IsSpace) < 0 && (strings.HasPrefix(normalized, "https://") || strings.HasPrefix(normalized, "http://"))
}

func lyricsWebURL(input string) (*url.URL, bool) {
	if strings.IndexFunc(input, unicode.IsSpace) >= 0 {
		return nil, false
	}
	page, err := url.Parse(input)
	return page, err == nil && (page.Scheme == "https" || page.Scheme == "http") && page.Hostname() != "" && page.User == nil
}

func verifiedLyricURL(page *url.URL) (lyricEdition, bool) {
	if !strings.EqualFold(page.Host, "en.wikisource.org") {
		return lyricEdition{}, false
	}
	var name, revision string
	switch {
	case page.Path == "/w/index.php":
		name, revision = page.Query().Get("title"), page.Query().Get("oldid")
	case strings.HasPrefix(page.Path, "/wiki/Special:PermanentLink/"):
		revision = strings.TrimPrefix(page.Path, "/wiki/Special:PermanentLink/")
	case strings.HasPrefix(page.Path, "/wiki/"):
		name = strings.TrimPrefix(page.Path, "/wiki/")
		revision = page.Query().Get("oldid")
	}
	name = strings.ReplaceAll(name, "_", " ")
	if name == "" && revision == "" {
		return lyricEdition{}, false
	}
	for _, edition := range publicLyricEditions {
		if (name == "" || name == edition.page) && (revision == "" || revision == strconv.Itoa(edition.revision)) {
			return edition, true
		}
	}
	return lyricEdition{}, false
}

func duckDuckGoQuery(page *url.URL) (string, bool) {
	switch strings.ToLower(page.Host) {
	case "duckduckgo.com", "html.duckduckgo.com", "lite.duckduckgo.com":
		switch strings.TrimSuffix(page.Path, "/") {
		case "", "/html", "/lite":
			return strings.TrimSpace(page.Query().Get("q")), true
		}
	}
	return "", false
}

func findLyrics(ctx context.Context, input, key string) (assistantDraft, error) {
	query := input
	if page, ok := lyricsWebURL(input); ok {
		if edition, verified := verifiedLyricURL(page); verified {
			return edition.draft(ctx, key)
		}
		var searchURL bool
		query, searchURL = duckDuckGoQuery(page)
		if !searchURL {
			return assistantDraft{}, errors.New("that URL does not match a verified public-domain lyrics edition")
		}
	} else if strings.Contains(input, "://") {
		return assistantDraft{}, errors.New("enter a valid Wikisource page or DuckDuckGo search URL")
	} else if edition, ok := verifiedLyricTitle(input); ok {
		return edition.draft(ctx, key)
	} else {
		title := lyricTitleKey(input)
		if title == "" {
			query = ""
		} else if !strings.Contains(" "+title+" ", " lyrics ") {
			query += " lyrics"
		}
	}
	if query == "" || utf8.RuneCountInString(query) > 400 {
		return assistantDraft{}, errors.New("enter a song title or a DuckDuckGo search up to 400 characters")
	}
	links := searchDuckDuckGo(ctx, query)
	for _, link := range links {
		if page, ok := lyricsWebURL(link.URL); ok {
			if edition, verified := verifiedLyricURL(page); verified {
				return edition.draft(ctx, key)
			}
		}
	}
	fallback := lyricsSearchLink{Title: "Open the search in DuckDuckGo", URL: "https://duckduckgo.com/?" + url.Values{"q": {query}}.Encode()}
	if len(links) == 0 {
		return assistantDraft{Note: "DuckDuckGo returned no accessible results. You can open the search directly.", Links: []lyricsSearchLink{fallback}}, nil
	}
	return assistantDraft{Note: "DuckDuckGo found links. Automatic import requires a verified public-domain edition.", Links: links}, nil
}

func searchDuckDuckGo(ctx context.Context, query string) []lyricsSearchLink {
	endpoint := "https://html.duckduckgo.com/html/?" + url.Values{"q": {query}}.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil
	}
	req.Header.Set("User-Agent", "Vuno/"+version+" (https://github.com/oneworkspacestudio/one-workspace)")
	client := http.Client{Timeout: 8 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}}
	response, err := client.Do(req)
	if err != nil {
		return nil
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil
	}
	root, err := html.Parse(io.LimitReader(response.Body, 512<<10))
	if err != nil {
		return nil
	}
	seen := make(map[string]bool)
	var links []lyricsSearchLink
	for node := range root.Descendants() {
		if node.Type != html.ElementNode || node.Data != "a" || !htmlHasClass(node, "result__a") {
			continue
		}
		var href string
		for _, attr := range node.Attr {
			if attr.Key == "href" {
				href = attr.Val
				break
			}
		}
		page := duckDuckGoResultURL(href)
		if page == nil || seen[page.String()] {
			continue
		}
		var heading strings.Builder
		for part := range node.Descendants() {
			if part.Type == html.TextNode {
				heading.WriteString(part.Data)
			}
		}
		title := strings.Join(strings.Fields(heading.String()), " ")
		if title == "" {
			title = page.Hostname()
		}
		seen[page.String()] = true
		links = append(links, lyricsSearchLink{Title: title, URL: page.String()})
		if len(links) == 5 {
			break
		}
	}
	return links
}

func duckDuckGoResultURL(href string) *url.URL {
	link, err := url.Parse(href)
	if err != nil {
		return nil
	}
	if (link.Host == "" || link.Host == "duckduckgo.com" || link.Host == "html.duckduckgo.com") && link.Path == "/l/" {
		href = link.Query().Get("uddg")
	}
	target, ok := lyricsWebURL(href)
	if !ok || target.Host == "duckduckgo.com" || target.Host == "html.duckduckgo.com" || target.Host == "lite.duckduckgo.com" {
		return nil
	}
	return target
}
