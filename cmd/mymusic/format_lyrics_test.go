package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestFormatLyricsAppliesOnlyFormatting(t *testing.T) {
	const original = "a lantern lights the path we wait beneath the trees"
	const formatted = "[Verse 1]\nA lantern lights the path.\nWe wait beneath the trees."
	old := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = old })
	calls := 0
	next := formatted
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		calls++
		var input struct{ Messages []map[string]string }
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			t.Fatal(err)
		}
		if len(input.Messages) != 2 || input.Messages[1]["content"] != original {
			t.Fatalf("format request did not use the supplied lyrics: %+v", input)
		}
		body, err := json.Marshal(map[string]any{"choices": []map[string]any{{"message": map[string]string{"content": next}}}})
		if err != nil {
			t.Fatal(err)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(body)))}, nil
	})
	app := application{dir: t.TempDir(), config: func() engineSettings {
		return engineSettings{DeepSeekKey: "fixture-key"}
	}}
	routes := app.routes()
	format := func(body string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/assist", strings.NewReader(body)))
		return w
	}
	if result := format(`{"Mode":"format","Prompt":"A title without supplied lyrics"}`); result.Code != 400 || calls != 0 {
		t.Fatalf("format accepted a title without lyrics: %d, requests=%d", result.Code, calls)
	}
	body := `{"Mode":"format","Lyrics":"` + original + `"}`
	result := format(body)
	var draft assistantDraft
	if err := json.Unmarshal(result.Body.Bytes(), &draft); err != nil || result.Code != 200 || draft.Text != strings.ReplaceAll(formatted, ".", ",") {
		t.Fatalf("valid formatting returned %d: %s", result.Code, result.Body)
	}
	for _, rewrite := range []string{
		"[Verse 1]\nA lantern lights the path.\nWe sing beneath the trees.",
		"[Verse 1]\nWe wait beneath the trees.\nA lantern lights the path.",
		"[Verse 1]\nA lantern lights the path.",
		"[Verse 1]\nA lantern lights the path.\nWe wait beneath the trees.\n[Added line]",
	} {
		next = rewrite
		if result := format(body); result.Code != 400 {
			t.Fatalf("format accepted revised lyrics: %d %s", result.Code, result.Body)
		}
	}
}

func TestFormatLongLyricsAddsVerseTagsAndLineCommas(t *testing.T) {
	lyrics := strings.Repeat("a lantern lights the path\nwe wait beneath the trees\n\n", 750)
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	requests := 0
	http.DefaultTransport = assistTransport(func(r *http.Request) (*http.Response, error) {
		requests++
		var input struct{ Messages []struct{ Content string } }
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil || len(input.Messages) != 2 {
			t.Fatalf("bad formatting request: %v", err)
		}
		formatted := strings.ToUpper(strings.ReplaceAll(input.Messages[1].Content, "path", "path!"))
		body, err := json.Marshal(map[string]any{"choices": []any{map[string]any{"message": map[string]string{"content": formatted}}}})
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(string(body)))}, err
	})
	app := application{config: func() engineSettings { return engineSettings{DeepSeekKey: "fixture-key"} }}
	request, _ := json.Marshal(map[string]string{"Mode": "format", "Lyrics": lyrics})
	w := httptest.NewRecorder()
	app.routes().ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/assist", strings.NewReader(string(request))))
	var draft assistantDraft
	if err := json.Unmarshal(w.Body.Bytes(), &draft); w.Code != http.StatusOK || err != nil || requests < 2 ||
		len(draft.Text) <= 12000 || !keepsLyricWords(lyrics, draft.Text) ||
		!strings.Contains(draft.Text, "[Verse 1]\nA LANTERN LIGHTS THE PATH,\nWE WAIT BENEATH THE TREES,") ||
		!strings.Contains(draft.Text, "[Verse 2]") {
		t.Fatalf("expected a complete formatted result, HTTP %d, %d requests, %d bytes: %v", w.Code, requests, len(draft.Text), err)
	}
}

func TestLyricLayoutKeepsChorusAndTagsAboveBlankLines(t *testing.T) {
	input := "[Verse]\n\nWalk by the late train.\n\n[Chorus]\nCome home!\n\nWait for the first light"
	want := "[Verse 1]\n\nWalk by the late train,\n\n[Chorus]\nCome home,\n\n[Verse 2]\nWait for the first light,"
	if actual := lyricLayout(input); actual != want {
		t.Fatalf("formatted layout:\n%s", actual)
	}
}

func TestFormatLyricsKeepsContractions(t *testing.T) {
	if !keepsLyricWords("I won’t go by myself", "[Verse]\nI won't go by myself.") {
		t.Fatal("formatting typographic punctuation changed words")
	}
	if keepsLyricWords("I won't go by myself", "I won t go by myself") {
		t.Fatal("formatting split a contraction")
	}
}
