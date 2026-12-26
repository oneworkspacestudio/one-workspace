package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func TestLyricsLookupRecognizesVerifiedPageURLs(t *testing.T) {
	for _, address := range []string{
		"https://en.wikisource.org/wiki/Rhymes_for_the_Nursery/The_Star",
		"https://en.wikisource.org/w/index.php?title=Rhymes+for+the+Nursery%2FThe+Star&oldid=6414338",
		"https://en.wikisource.org/wiki/Special:PermanentLink/6414338",
	} {
		if input, ok := lyricsLookupTitle(address); !ok || input != address {
			t.Fatalf("bare page link was not recognized: %s", address)
		}
		page, _ := lyricsWebURL(address)
		if edition, ok := verifiedLyricURL(page); !ok || edition.revision != 6414338 {
			t.Fatalf("verified edition was not recognized for %s", address)
		}
	}
	for _, address := range []string{
		"https://en.wikisource.org/w/index.php?title=Unrelated+song&oldid=6414338",
		"https://en.wikisource.org/wiki/Rhymes_for_the_Nursery/The_Star?oldid=42",
		"https://en.wikisource.org.example.test/w/index.php?oldid=6414338",
	} {
		page, _ := lyricsWebURL(address)
		if _, ok := verifiedLyricURL(page); ok {
			t.Fatalf("unverified source was accepted: %s", address)
		}
	}
}

func TestDuckDuckGoSearchURLAndUnavailableSearch(t *testing.T) {
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	calls := 0
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.URL.Host != "html.duckduckgo.com" || r.URL.Query().Get("q") != "a synthetic song" || r.Header.Get("Authorization") != "" {
			t.Fatalf("unexpected search request: %v", r.URL)
		}
		return &http.Response{StatusCode: http.StatusTooManyRequests, Body: io.NopCloser(strings.NewReader(""))}, nil
	})
	const address = "https://duckduckgo.com/?q=a+synthetic+song&other=ignored"
	draft, err := findLyrics(context.Background(), address, "test-key")
	if err != nil || len(draft.Links) != 1 || draft.Links[0].URL != "https://duckduckgo.com/?q=a+synthetic+song" || draft.Lyrics != "" || calls != 1 {
		t.Fatalf("search fallback returned %+v, %v", draft, err)
	}
	if _, err := findLyrics(context.Background(), "http://127.0.0.1:8001/lyrics", "test-key"); err == nil || calls != 1 {
		t.Fatalf("unverified URL resulted in a network request or no error: %v", err)
	}
}

func TestDuckDuckGoSearchFetchesOnlyThePinnedEdition(t *testing.T) {
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	var calls []string
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls = append(calls, r.URL.Host)
		switch r.URL.Host {
		case "html.duckduckgo.com":
			const results = `<a class="result__a" href="https://example.test/lyrics">Other lyrics page</a>
<a class="result__a" href="https://en.wikisource.org/wiki/Rhymes_for_the_Nursery/The_Star">The Star</a>`
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(results))}, nil
		case "en.wikisource.org":
			if r.URL.Path != "/w/api.php" || r.URL.Query().Get("oldid") != "6414338" || r.Header.Get("Authorization") != "" {
				t.Fatalf("search did not use the pinned edition: %v", r.URL)
			}
			return &http.Response{StatusCode: http.StatusServiceUnavailable, Body: io.NopCloser(strings.NewReader(""))}, nil
		default:
			t.Fatalf("search followed an unverified target: %v", r.URL)
			return nil, nil
		}
	})
	_, err := findLyrics(context.Background(), "https://duckduckgo.com/?q=The+Star+lyrics", "test-key")
	if err == nil || !slices.Equal(calls, []string{"html.duckduckgo.com", "en.wikisource.org"}) {
		t.Fatalf("lookup returned %v with these requests: %v", err, calls)
	}
}

func TestOrdinaryLyricsDraftUsesExistingDeepSeekPrompt(t *testing.T) {
	const idea = "Write original lyrics about an early train."
	const instruction = "Write original song lyrics, with section tags such as [Verse 1] and [Chorus]. Follow the requested language and structure. Return only the lyrics."
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	calls := 0
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.URL.String() != "https://api.deepseek.com/chat/completions" {
			t.Fatalf("ordinary drafting made a lookup request: %v", r.URL)
		}
		var payload struct {
			Messages []struct{ Role, Content string }
		}
		want := []struct{ Role, Content string }{{"system", instruction}, {"user", idea}}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil || !slices.Equal(payload.Messages, want) {
			t.Fatalf("ordinary drafting prompt changed: %+v", payload.Messages)
		}
		const response = `{"choices":[{"message":{"content":"[Verse 1]\nAn early train rolls past the field"}}]}`
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(response))}, nil
	})
	w := httptest.NewRecorder()
	app := application{config: func() engineSettings { return engineSettings{DeepSeekKey: "test-key"} }}
	app.routes().ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/assist", strings.NewReader(`{"Prompt":"`+idea+`","Mode":"lyrics"}`)))
	if w.Code != http.StatusOK || calls != 1 {
		t.Fatalf("ordinary lyrics draft returned %d after %d requests: %s", w.Code, calls, w.Body)
	}
}
