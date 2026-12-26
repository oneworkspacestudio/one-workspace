package main

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestLyricsLookupPrompt(t *testing.T) {
	for prompt, title := range map[string]string{
		"Get lyrics for 'walking at the zoo' song.":                                "walking at the zoo",
		"Could you please find the lyrics for the song called “Three Blind Mice”?": "Three Blind Mice",
		"Lyrics to Jack and Jill please":                                           "Jack and Jill",
		"get lyrics":                                                               "",
	} {
		if actual, ok := lyricsLookupTitle(prompt); !ok || actual != title {
			t.Errorf("%q returned %q (%t), want %q", prompt, actual, ok, title)
		}
	}
	if _, ok := lyricsLookupTitle("Write original lyrics for a song about zoo animals."); ok {
		t.Fatal("original lyrics prompt was treated as a lookup")
	}
}

func TestLyricsLookupMissReturnsLinksWithoutFetchingTheirContent(t *testing.T) {
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	calls := 0
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.URL.Host != "html.duckduckgo.com" || r.URL.Query().Get("q") != "walking at the zoo lyrics" || r.Header.Get("Authorization") != "" {
			t.Fatalf("unexpected search request: %v", r.URL)
		}
		const result = `<a class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.test%2Fsong">Example song</a>
<a class="result__a" href="javascript:alert(1)">Invalid destination</a>
<a class="result__a" href="https://example.test/song">Duplicate song</a>`
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(result))}, nil
	})
	app := application{config: func() engineSettings { return engineSettings{DeepSeekKey: "test-key"} }}
	for _, mode := range []string{"both", "lyrics"} {
		w := httptest.NewRecorder()
		body := fmt.Sprintf(`{"Prompt":"Get lyrics for 'walking at the zoo' song.","Mode":%q}`, mode)
		app.routes().ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/assist", strings.NewReader(body)))
		var draft assistantDraft
		if err := json.Unmarshal(w.Body.Bytes(), &draft); w.Code != http.StatusOK || err != nil || draft.Lyrics != "" || len(draft.Links) != 1 || draft.Links[0].URL != "https://example.test/song" {
			t.Fatalf("lookup miss returned %d: %s", w.Code, w.Body)
		}
	}
	if calls != 2 {
		t.Fatalf("expected one search per request, got %d calls", calls)
	}
}

func TestPublicLyricsUsesVerifiedTextAndRetainsItOnFormattingFailure(t *testing.T) {
	const markup = `<p>Site heading<br>Exclude this.</p><div class="prp-pages-output">
<p>Lanterns gently glow<br>By the quiet stream<sup>[1]</sup></p></div>`
	const lyrics = "Lanterns gently glow\nBy the quiet stream"
	const layout = "[Verse 1]\nLanterns gently glow.\nBy the quiet stream."
	edition := lyricEdition{title: "The Lantern", book: "Fixture (1895)", revision: 42, digest: fmt.Sprintf("%x", sha256.Sum256([]byte(lyrics)))}
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	reply := layout
	calls := 0
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		var body any
		switch r.URL.Host {
		case "en.wikisource.org":
			if r.URL.Path != "/w/api.php" || r.URL.Query().Get("oldid") != "42" || r.Header.Get("Authorization") != "" {
				t.Fatalf("unexpected Wikisource request %v", r.URL)
			}
			body = map[string]any{"parse": map[string]any{"revid": 42, "text": markup}}
		case "api.deepseek.com":
			var request struct{ Messages []map[string]string }
			if err := json.NewDecoder(r.Body).Decode(&request); err != nil || len(request.Messages) != 2 || request.Messages[1]["content"] != lyrics {
				t.Fatalf("DeepSeek did not receive the extracted words: %v", err)
			}
			body = map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": reply}}}}
		default:
			t.Fatalf("unexpected request to %s", r.URL.Host)
		}
		data, err := json.Marshal(body)
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(data)))}, err
	})
	ctx := context.Background()
	if draft, err := edition.draft(ctx, ""); err != nil || draft.Lyrics != lyrics || draft.Title != edition.title || calls != 1 {
		t.Fatalf("keyless lookup returned %+v, %v", draft, err)
	}
	if draft, err := edition.draft(ctx, "test-key"); err != nil || draft.Lyrics != layout || draft.Note != "" || calls != 3 {
		t.Fatalf("formatted lookup returned %+v, %v", draft, err)
	}
	reply = "Changed words"
	if draft, err := edition.draft(ctx, "test-key"); err != nil || draft.Lyrics != lyrics || draft.Note == "" || calls != 5 {
		t.Fatalf("formatting fallback returned %+v, %v", draft, err)
	}
	edition.digest = "changed"
	if _, err := edition.draft(ctx, "test-key"); err == nil || calls != 6 {
		t.Fatalf("changed source returned %v after %d calls", err, calls)
	}
}
