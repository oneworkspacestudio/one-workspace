//go:debug httpmuxgo121=0

package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/oneworkspacestudio/one-workspace/internal/platform"
)

//go:embed web/*
var assets embed.FS

const (
	version        = "0.1.0-preview.13"
	defaultEngine  = "http://127.0.0.1:8001"
	maxAudio       = 100 << 20
	maxTextRequest = 2 << 20
)

type track struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Format      string    `json:"format"`
	Created     time.Time `json:"created"`
	HasCreation bool      `json:"hasCreation,omitempty"`
}

type savedTrack struct {
	track
	Creation *generation `json:"creation,omitempty"`
}

func request(ctx context.Context, endpoint, key string, body any) (*http.Response, error) {
	var input io.Reader
	method := "GET"
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return nil, err
		}
		input = bytes.NewReader(data)
		method = "POST"
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, input)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if key != "" {
		req.Header.Set("Authorization", "Bearer "+key)
	}
	client := http.Client{Timeout: 2 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	if res.StatusCode != http.StatusOK {
		res.Body.Close()
		return nil, fmt.Errorf("service returned HTTP %d", res.StatusCode)
	}
	return res, nil
}

func query(ctx context.Context, endpoint, key string, body, out any) error {
	res, err := request(ctx, endpoint, key, body)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	return json.NewDecoder(io.LimitReader(res.Body, 4<<20)).Decode(out)
}

type aceResponse[T any] struct {
	Data T   `json:"data"`
	Code int `json:"code"`
}

type generation struct {
	Title         string
	Prompt        string
	Lyrics        string
	Seconds       int
	BPM           int
	AutoDuration  bool
	VocalLanguage string
	Singer        string
	Instrumental  bool
	Describe      bool
}

type application struct {
	dir    string
	config func() engineSettings
	freeze *sync.RWMutex
}

func (app application) generate(ctx context.Context, body map[string]any, item track, song generation, progress func(string, *generationPreview)) error {
	settings := app.config()
	engine, key := settings.Engine, settings.ACEKey
	var preview generationPreview
	report := func(stage string) {
		if preview.taskID == "" {
			progress(stage, nil)
			return
		}
		snapshot := preview
		progress(stage, &snapshot)
	}
	if engine == defaultEngine {
		if err := ensureEngine(ctx, settings, launchLocalEngine, report); err != nil {
			return err
		}
	}
	report("Submitting the track to the engine.")
	ctx, cancel := context.WithTimeout(ctx, 30*time.Minute)
	defer cancel()
	var start aceResponse[struct {
		TaskID      string `json:"task_id"`
		LiveUpdates bool   `json:"live_updates"`
	}]
	if err := query(ctx, engine+"/release_task", key, body, &start); err != nil {
		return fmt.Errorf("ACE-Step submission: %w", err)
	}
	if start.Code != 200 || start.Data.TaskID == "" {
		return errors.New("ACE-Step did not return a job ID")
	}
	poll := map[string]any{"task_id_list": []string{start.Data.TaskID}}
	if start.Data.LiveUpdates {
		preview.engine, preview.taskID = settings, start.Data.TaskID
		poll["events_since"] = 0
	}
	var musicTokens, targetTokens int
	stage := "Generating your track."
	report(stage)
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
		var result aceResponse[[]struct {
			Status  int
			Result  string
			Updates *struct {
				Cursor       int64 `json:"cursor"`
				Frames       int64 `json:"frames"`
				MusicTokens  int   `json:"music_tokens"`
				TargetTokens int   `json:"target_tokens"`
			}
		}]
		if err := query(ctx, engine+"/query_result", key, poll, &result); err != nil {
			return err
		}
		if result.Code != 200 {
			return errors.New("ACE-Step could not read the job")
		}
		if len(result.Data) == 0 {
			continue
		}
		if update := result.Data[0].Updates; start.Data.LiveUpdates && update != nil {
			poll["events_since"] = update.Cursor
			preview.Frames = max(preview.Frames, update.Frames)
			musicTokens = max(musicTokens, update.MusicTokens)
			if update.TargetTokens > 0 {
				targetTokens = update.TargetTokens
			}
			if targetTokens > 0 && musicTokens > 0 {
				preview.Percent = int(min(99, 100*float64(musicTokens)/float64(targetTokens)))
			}
			report(stage)
		}
		if result.Data[0].Status == 0 {
			continue
		}
		if result.Data[0].Status != 1 {
			return errors.New("ACE-Step generation failed. See the engine log for details.")
		}
		var files []struct{ File string }
		if err := json.Unmarshal([]byte(result.Data[0].Result), &files); err != nil || len(files) == 0 {
			return errors.New("ACE-Step returned no audio")
		}
		file, err := url.Parse(files[0].File)
		if err != nil || file.IsAbs() || file.Host != "" || file.Path != "/v1/audio" || file.Query().Get("path") == "" {
			return errors.New("unexpected ACE-Step download URL")
		}
		report("Saving to your library.")
		res, err := request(ctx, engine+file.RequestURI(), key, nil)
		if err != nil {
			return err
		}
		defer res.Body.Close()
		if app.freeze != nil {
			app.freeze.RLock()
			defer app.freeze.RUnlock()
		}
		return app.save(item, res.Body, &song)
	}
}

func newTrack(title, format string) (track, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		title = "Untitled"
	}
	if len(title) > 240 {
		return track{}, errors.New("title is too long")
	}
	return track{ID: rand.Text(), Title: title, Format: format, Created: time.Now()}, nil
}

func validTrackID(id string) bool {
	return len(id) == 26 && strings.Trim(id, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567") == ""
}

func (app application) save(item track, input io.Reader, song *generation) error {
	buffer := bufio.NewReader(input)
	header, _ := buffer.Peek(12)
	if !audioMatches(item.Format, header) {
		return errors.New("audio contents do not match the selected format")
	}
	audioPath := filepath.Join(app.dir, item.ID+"."+item.Format)
	file, err := os.CreateTemp(app.dir, ".track-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	size, copyErr := io.Copy(file, io.LimitReader(buffer, maxAudio+1))
	closeErr := file.Close()
	if copyErr != nil || closeErr != nil || size == 0 || size > maxAudio {
		return errors.New("audio could not be saved or is larger than 100 MB")
	}
	if err := os.Rename(file.Name(), audioPath); err != nil {
		return err
	}
	item.HasCreation = song != nil
	record := savedTrack{track: item, Creation: song}
	if err := platform.SaveJSON(filepath.Join(app.dir, item.ID+".json"), record); err != nil {
		os.Remove(audioPath)
		return err
	}
	return nil
}

func (app application) library() ([]track, error) {
	entries, err := os.ReadDir(app.dir)
	if err != nil {
		return nil, err
	}
	items := []track{}
	for _, entry := range entries {
		if filepath.Ext(entry.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(app.dir, entry.Name()))
		var item track
		if err == nil && json.Unmarshal(data, &item) == nil && item.ID+".json" == entry.Name() {
			items = append(items, item)
		}
	}
	return items, nil
}

type assistantDraft struct {
	Text      string             `json:"text,omitempty"`
	Brief     string             `json:"brief,omitempty"`
	Lyrics    string             `json:"lyrics,omitempty"`
	Title     string             `json:"title,omitempty"`
	Source    string             `json:"source,omitempty"`
	SourceURL string             `json:"sourceUrl,omitempty"`
	Note      string             `json:"note,omitempty"`
	Links     []lyricsSearchLink `json:"links,omitempty"`
}

func assist(ctx context.Context, prompt, mode, key string) (assistantDraft, error) {
	if key == "" {
		return assistantDraft{}, errors.New("save a DeepSeek API key in Engine settings first")
	}
	const lyricsInstruction = "Write original song lyrics, with section tags such as [Verse 1] and [Chorus]. Follow the requested language and structure."
	const briefInstruction = "Write one concise music generation brief specifying genre, mood, instrumentation and production."
	var instruction string
	payload := map[string]any{"model": "deepseek-flash", "max_tokens": 1800, "thinking": map[string]string{"type": "disabled"}}
	switch mode {
	case "", "lyrics":
		instruction = lyricsInstruction + " Return only the lyrics."
	case "prompt":
		instruction = briefInstruction + " Return only the brief."
	case "both":
		instruction = briefInstruction + " " + lyricsInstruction + ` Return a JSON object with exactly two string fields, for example {"brief":"warm bass and light percussion","lyrics":"[Verse 1]\nFirst line"}.`
		payload["max_tokens"] = 2600
		payload["response_format"] = map[string]string{"type": "json_object"}
	case "format":
		instruction = formatLyricsInstruction
		payload["max_tokens"] = 32768
	default:
		return assistantDraft{}, errors.New("choose a valid DeepSeek draft action")
	}
	payload["messages"] = []map[string]string{{"role": "system", "content": instruction}, {"role": "user", "content": prompt}}
	var result struct {
		Choices []struct {
			Message      struct{ Content string }
			FinishReason string `json:"finish_reason"`
		}
	}
	if err := query(ctx, "https://api.deepseek.com/chat/completions", key, payload, &result); err != nil {
		return assistantDraft{}, fmt.Errorf("DeepSeek: %w", err)
	}
	if len(result.Choices) == 0 || strings.TrimSpace(result.Choices[0].Message.Content) == "" {
		return assistantDraft{}, errors.New("DeepSeek returned an empty draft")
	}
	choice := result.Choices[0]
	if choice.FinishReason == "length" {
		return assistantDraft{}, errors.New("DeepSeek's draft was cut short. Try a shorter brief or fewer sections.")
	}
	text := strings.TrimSpace(choice.Message.Content)
	if mode == "format" && !keepsLyricWords(prompt, text) {
		return assistantDraft{}, errors.New("DeepSeek changed the lyrics. Your original words were kept.")
	}
	if mode != "both" {
		return assistantDraft{Text: text}, nil
	}
	var draft struct{ Brief, Lyrics string }
	if err := json.Unmarshal([]byte(text), &draft); err != nil {
		return assistantDraft{}, errors.New("DeepSeek returned an unreadable draft")
	}
	draft.Brief, draft.Lyrics = strings.TrimSpace(draft.Brief), strings.TrimSpace(draft.Lyrics)
	if draft.Brief == "" || draft.Lyrics == "" {
		return assistantDraft{}, errors.New("DeepSeek did not return both the brief and the lyrics")
	}
	return assistantDraft{Brief: draft.Brief, Lyrics: draft.Lyrics}, nil
}

func respond(w http.ResponseWriter, value any, err error) {
	w.Header().Set("Content-Type", "application/json")
	if err != nil {
		w.WriteHeader(http.StatusBadRequest)
		value = map[string]string{"error": err.Error()}
	}
	json.NewEncoder(w).Encode(value)
}

func (app application) routes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		html, _ := assets.ReadFile("web/index.html")
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Write(html)
	})
	for _, name := range []string{"app.js", "style.css"} {
		mux.HandleFunc("GET /"+name, func(w http.ResponseWriter, r *http.Request) {
			data, _ := assets.ReadFile("web/" + name)
			http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(data))
		})
	}
	app.register(mux, func(fn http.HandlerFunc) http.HandlerFunc { return fn })
	return mux
}

func (app application) register(mux *http.ServeMux, protect func(http.HandlerFunc) http.HandlerFunc) {
	handle := func(pattern string, fn http.HandlerFunc) { mux.HandleFunc(pattern, protect(fn)) }
	handle("GET /api/settings", func(w http.ResponseWriter, r *http.Request) {
		settings := app.config()
		health, err := readEngineHealth(r.Context(), settings)
		respond(w, map[string]any{"engine": settings.Engine, "assistant": settings.DeepSeekKey != "", "ready": err == nil && health.Status == "ok", "message": health.Message}, nil)
	})
	handle("GET /api/library/{id}/creation", func(w http.ResponseWriter, r *http.Request) {
		id := r.PathValue("id")
		if !validTrackID(id) {
			http.NotFound(w, r)
			return
		}
		data, err := os.ReadFile(filepath.Join(app.dir, id+".json"))
		var item savedTrack
		if err != nil || json.Unmarshal(data, &item) != nil || item.ID != id || item.Creation == nil {
			http.NotFound(w, r)
			return
		}
		respond(w, item.Creation, nil)
	})
	handle("GET /audio/{name}", func(w http.ResponseWriter, r *http.Request) {
		name := r.PathValue("name")
		id, format, ok := strings.Cut(name, ".")
		if !ok || !validTrackID(id) || !validFormat(format) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", audioTypes[format])
		http.ServeFile(w, r, filepath.Join(app.dir, name))
	})
	handle("POST /api/import", func(w http.ResponseWriter, r *http.Request) {
		name := r.Header.Get("X-Audio-Name")
		title, format, ok := strings.Cut(name, "|")
		if !ok || !validFormat(format) {
			respond(w, nil, errors.New("choose WAV, MP3, OGG, FLAC or M4A audio"))
			return
		}
		decoded, err := url.PathUnescape(title)
		if err != nil {
			respond(w, nil, errors.New("invalid audio title"))
			return
		}
		item, err := newTrack(decoded, format)
		if err == nil {
			err = app.save(item, r.Body, nil)
		}
		respond(w, item, err)
	})
	app.generationRoutes(handle)
	handle("POST /api/assist", func(w http.ResponseWriter, r *http.Request) {
		var input struct{ Prompt, Lyrics, Mode string }
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxTextRequest)).Decode(&input); err != nil {
			respond(w, nil, errors.New("invalid DeepSeek request"))
			return
		}
		text := strings.TrimSpace(input.Prompt)
		if input.Mode == "format" {
			text = strings.TrimSpace(input.Lyrics)
			if len(lyricWords(text)) == 0 {
				respond(w, nil, errors.New("paste or import lyrics to format"))
				return
			}
			result, err := formatSongLyrics(r.Context(), text, app.config().DeepSeekKey)
			respond(w, result, err)
			return
		} else if text == "" || utf8.RuneCountInString(text) > 4000 {
			respond(w, nil, errors.New("enter a music brief first"))
			return
		}
		key := app.config().DeepSeekKey
		if input.Mode == "" || input.Mode == "lyrics" || input.Mode == "both" {
			if title, ok := lyricsLookupTitle(text); ok {
				result, err := findLyrics(r.Context(), title, key)
				respond(w, result, err)
				return
			}
		}
		result, err := assist(r.Context(), text, input.Mode, key)
		respond(w, result, err)
	})
}

var audioTypes = map[string]string{
	"wav": "audio/wav", "mp3": "audio/mpeg", "ogg": "audio/ogg", "flac": "audio/flac", "m4a": "audio/mp4",
}

func validFormat(format string) bool { return audioTypes[format] != "" }

func audioMatches(format string, data []byte) bool {
	if len(data) < 12 {
		return false
	}
	switch format {
	case "wav":
		return string(data[0:4]) == "RIFF" && string(data[8:12]) == "WAVE"
	case "mp3":
		return string(data[0:3]) == "ID3" || data[0] == 255 && data[1]&224 == 224
	case "ogg":
		return string(data[0:4]) == "OggS"
	case "flac":
		return string(data[0:4]) == "fLaC"
	case "m4a":
		return string(data[4:8]) == "ftyp"
	}
	return false
}

func validEngine(engine string) bool {
	base, err := url.Parse(engine)
	return err == nil && base.Scheme == "http" && (base.Hostname() == "127.0.0.1" || base.Hostname() == "::1") && base.User == nil && base.Path == "" && base.RawQuery == "" && base.Fragment == "" && !base.ForceQuery
}

func main() {
	if len(os.Args) > 1 {
		if err := runManaged(); err != nil {
			log.Fatal(err)
		}
		return
	}
	defaults := engineSettings{Engine: os.Getenv("MYMUSIC_ACE_URL"), ACEKey: os.Getenv("ACESTEP_API_KEY"), DeepSeekKey: os.Getenv("DEEPSEEK_API_KEY")}
	if defaults.Engine == "" {
		defaults.Engine = defaultEngine
	}
	config, err := os.UserConfigDir()
	if err != nil {
		log.Fatal(err)
	}
	dir := os.Getenv("MYMUSIC_DATA")
	if dir == "" {
		dir = filepath.Join(config, "One Workspace", "My Music", "Audio")
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		log.Fatal(err)
	}
	settings, err := openEngineSettings(filepath.Join(dir, "engine-settings"), defaults)
	if err != nil {
		log.Fatal(err)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}
	host := listener.Addr().String()
	origin := "http://" + host
	prefix := "/" + rand.Text()
	routes := application{dir: dir, config: settings.snapshot}.routes()
	routes.HandleFunc("PUT /api/settings", settings.handler(nil))
	mux := http.StripPrefix(prefix, routes)
	server := http.Server{ReadHeaderTimeout: 10 * time.Second, MaxHeaderBytes: 16384, Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		readOnly := r.Method == "GET" || r.Method == "HEAD"
		if r.Host != host || !strings.HasPrefix(r.URL.Path, prefix+"/") || (!readOnly && r.Header.Get("Origin") != origin) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
		mux.ServeHTTP(w, r)
	})}
	launch := origin + prefix + "/"
	fmt.Println("Vuno • " + launch)
	if os.Getenv("MYMUSIC_NO_BROWSER") != "1" {
		edge := filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe")
		if _, err := os.Stat(edge); err == nil {
			if err := exec.Command(edge, "--app="+launch).Start(); err != nil {
				log.Print(err)
			}
		} else {
			if err := exec.Command("rundll32", "url.dll,FileProtocolHandler", launch).Start(); err != nil {
				log.Print(err)
			}
		}
	}
	log.Fatal(server.Serve(listener))
}
