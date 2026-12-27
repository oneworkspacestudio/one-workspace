package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestGenerationTransitionsInLibrary(t *testing.T) {
	var complete atomic.Bool
	var submissions atomic.Int32
	wavHeader := []byte("RIFF\x00\x00\x00\x00WAVE")
	pcm := []byte{0, 0, 0, 0, 1, 2, 3, 4, 0, 0, 0, 0, 5, 6, 7, 8}
	engine := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/release_task":
			submissions.Add(1)
			fmt.Fprint(w, `{"code":200,"data":{"task_id":"test-job","live_updates":true}}`)
		case "/query_result":
			var poll struct {
				Cursor *int `json:"events_since"`
			}
			if err := json.NewDecoder(r.Body).Decode(&poll); err != nil || poll.Cursor == nil {
				http.Error(w, "missing cursor", http.StatusBadRequest)
				return
			}
			if !complete.Load() {
				fmt.Fprint(w, `{"code":200,"data":[{"status":0,"updates":{"cursor":9,"target_tokens":500,"music_tokens":250,"frames":2}}]}`)
				return
			}
			if *poll.Cursor != 9 {
				http.Error(w, "incorrect cursor", http.StatusBadRequest)
				return
			}
			fmt.Fprint(w, `{"code":200,"data":[{"status":1,"result":"[{\"file\":\"/v1/audio?path=test-job\"}]"}]}`)
		case "/v1/preview":
			if r.URL.Query().Get("path") != "test-job" || r.URL.Query().Get("start") != "0" || r.URL.Query().Get("end") != "2" {
				http.Error(w, "incorrect bounds", http.StatusBadRequest)
				return
			}
			w.Write(pcm)
		case "/v1/audio":
			w.Write(wavHeader)
		default:
			http.NotFound(w, r)
		}
	}))
	defer engine.Close()
	app := application{dir: t.TempDir(), config: func() engineSettings {
		return engineSettings{Engine: engine.URL}
	}}
	server := app.routes()
	call := func(method, path, body string, out any) *httptest.ResponseRecorder {
		t.Helper()
		record := httptest.NewRecorder()
		server.ServeHTTP(record, httptest.NewRequest(method, path, strings.NewReader(body)))
		if out != nil {
			if record.Code != http.StatusOK {
				t.Fatalf("%s %s returned %d: %s", method, path, record.Code, record.Body)
			}
			if err := json.Unmarshal(record.Body.Bytes(), out); err != nil {
				t.Fatal(err)
			}
		}
		return record
	}
	const request = `{"Title":"Library fixture","Prompt":"Fixture brief","Seconds":20,"Instrumental":true}`
	var started generationJob
	call("POST", "/api/generate", request, &started)
	if started.ID == "" || started.Track.ID != started.ID || started.Done || started.Position != 0 {
		t.Fatalf("unexpected first job: %+v", started)
	}
	var visible []libraryItem
	call("GET", "/api/library?includeJobs=1", "", &visible)
	if len(visible) != 1 || visible[0].ID != started.ID || visible[0].Title != "Library fixture" || visible[0].Stage == "" {
		t.Fatalf("pending library rows: %+v", visible)
	}
	var saved []track
	call("GET", "/api/library", "", &saved)
	if len(saved) != 0 {
		t.Fatalf("pending track appeared in playable library: %+v", saved)
	}
	audioPath := "/audio/" + started.ID + ".wav"
	if record := call("GET", audioPath, "", nil); record.Code != http.StatusNotFound {
		t.Fatalf("pending audio returned %d", record.Code)
	}
	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		call("GET", "/api/library?includeJobs=1", "", &visible)
		if visible[0].Preview != nil && visible[0].Preview.Frames == 2 {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	if visible[0].Preview == nil || visible[0].Preview.Percent != 50 || visible[0].Preview.Frames != 2 {
		t.Fatalf("pending live progress: %+v", visible[0].Preview)
	}
	previewPath := "/api/generate/" + started.ID + "/preview"
	if preview := call("GET", previewPath+"?start=0", "", nil); preview.Code != http.StatusOK || !bytes.Equal(preview.Body.Bytes(), pcm) {
		t.Fatalf("pending preview returned %d: %q", preview.Code, preview.Body)
	}
	if preview := call("GET", previewPath+"?start=2", "", nil); preview.Code != http.StatusNoContent {
		t.Fatalf("empty preview returned %d", preview.Code)
	}
	if preview := call("GET", previewPath+"?start=3", "", nil); preview.Code != http.StatusRequestedRangeNotSatisfiable {
		t.Fatalf("out-of-range preview returned %d", preview.Code)
	}
	complete.Store(true)
	var finished generationJob
	deadline = time.Now().Add(8 * time.Second)
	for !finished.Done && time.Now().Before(deadline) {
		time.Sleep(25 * time.Millisecond)
		call("GET", "/api/generate/"+started.ID, "", &finished)
	}
	if !finished.Done || finished.Error != "" || finished.Track.ID != started.ID || submissions.Load() != 1 {
		t.Fatalf("unexpected completion: %+v, submissions=%d", finished, submissions.Load())
	}
	visible = nil
	call("GET", "/api/library?includeJobs=1", "", &visible)
	if len(visible) != 1 || visible[0].ID != started.ID || visible[0].Stage != "" || visible[0].Error != "" {
		t.Fatalf("completed library rows: %+v", visible)
	}
	if preview := call("GET", previewPath+"?start=0", "", nil); preview.Code != http.StatusOK || !bytes.Equal(preview.Body.Bytes(), pcm) {
		t.Fatalf("preview did not survive save: %d %q", preview.Code, preview.Body)
	}
	response := call("GET", audioPath, "", nil).Result()
	defer response.Body.Close()
	data, err := io.ReadAll(response.Body)
	if response.StatusCode != http.StatusOK || err != nil || !bytes.Equal(data, wavHeader) {
		t.Fatalf("saved audio: status=%d body=%q err=%v", response.StatusCode, data, err)
	}
}

func TestGenerationQueueAdvancesAfterFailureAndSavesCreation(t *testing.T) {
	var failFirst atomic.Bool
	submitted := make(chan string, 3)
	engine := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/release_task":
			var input struct{ Prompt string }
			if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
				t.Error(err)
			}
			submitted <- input.Prompt
			json.NewEncoder(w).Encode(map[string]any{"code": 200, "data": map[string]string{"task_id": input.Prompt}})
		case "/query_result":
			var input struct {
				IDs []string `json:"task_id_list"`
			}
			if err := json.NewDecoder(r.Body).Decode(&input); err != nil || len(input.IDs) != 1 {
				http.Error(w, "bad test input", http.StatusBadRequest)
				return
			}
			if input.IDs[0] == "First" {
				status := 0
				if failFirst.Load() {
					status = 2
				}
				fmt.Fprintf(w, `{"code":200,"data":[{"status":%d}]}`, status)
				return
			}
			fmt.Fprint(w, `{"code":200,"data":[{"status":1,"result":"[{\"file\":\"/v1/audio?path=test-job\"}]"}]}`)
		case "/v1/audio":
			io.WriteString(w, "RIFF\x00\x00\x00\x00WAVE")
		default:
			http.NotFound(w, r)
		}
	}))
	defer engine.Close()
	app := application{dir: t.TempDir(), config: func() engineSettings { return engineSettings{Engine: engine.URL} }}
	routes := app.routes()
	read := func(method, route, body string, target any) {
		t.Helper()
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, httptest.NewRequest(method, route, strings.NewReader(body)))
		if w.Code != http.StatusOK || json.Unmarshal(w.Body.Bytes(), target) != nil {
			t.Fatalf("%s %s returned %d: %s", method, route, w.Code, w.Body)
		}
	}
	submit := func(title, singer string) generationJob {
		t.Helper()
		var job generationJob
		body, _ := json.Marshal(generation{Title: title, Prompt: title, Lyrics: "A light on the shore", Singer: singer, Seconds: 30})
		read(http.MethodPost, "/api/generate", string(body), &job)
		return job
	}
	nextEngineRequest := func(want string) {
		t.Helper()
		select {
		case actual := <-submitted:
			if actual != want {
				t.Fatalf("engine got %q, want %q", actual, want)
			}
		case <-time.After(7 * time.Second):
			t.Fatalf("engine did not receive %q", want)
		}
	}
	finish := func(id string) generationJob {
		t.Helper()
		stop := time.Now().Add(9 * time.Second)
		for time.Now().Before(stop) {
			var job generationJob
			read(http.MethodGet, "/api/generate/"+id, "", &job)
			if job.Done {
				return job
			}
			time.Sleep(30 * time.Millisecond)
		}
		t.Fatal("job did not finish")
		return generationJob{}
	}
	first, second, third := submit("First", ""), submit("Second", "female"), submit("Third", "male")
	if first.ID == second.ID || second.ID == third.ID || first.Position != 0 || second.Position != 1 || third.Position != 2 {
		t.Fatalf("unexpected queue positions: %d, %d, %d", first.Position, second.Position, third.Position)
	}
	nextEngineRequest("First")
	select {
	case unexpected := <-submitted:
		t.Fatalf("engine started a queued item before the active item finished: %s", unexpected)
	default:
	}
	failFirst.Store(true)
	nextEngineRequest("Female lead vocals. Second")
	var waiting generationJob
	read(http.MethodGet, "/api/generate/"+third.ID, "", &waiting)
	if waiting.Position != 1 {
		t.Fatalf("the third job stayed at position %d", waiting.Position)
	}
	nextEngineRequest("Male lead vocals. Third")
	if one, two, three := finish(first.ID), finish(second.ID), finish(third.ID); one.Error == "" || two.Error != "" || three.Error != "" {
		t.Fatalf("unexpected finish states: %q, %q, %q", one.Error, two.Error, three.Error)
	}
	var saved []track
	read(http.MethodGet, "/api/library", "", &saved)
	if len(saved) != 2 || !saved[0].HasCreation || !saved[1].HasCreation {
		t.Fatalf("saved tracks lack reusable inputs: %+v", saved)
	}
	var creation generation
	read(http.MethodGet, "/api/library/"+second.ID+"/creation", "", &creation)
	if creation.Prompt != "Second" || creation.Lyrics != "A light on the shore" || creation.Singer != "female" {
		t.Fatalf("stored creation differs from inputs: %+v", creation)
	}
}
