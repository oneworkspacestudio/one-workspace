package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sync"
	"time"
)

type generationJob struct {
	ID    string `json:"id"`
	Done  bool   `json:"done"`
	Track track  `json:"track"`
	Error string `json:"error,omitempty"`
	Stage string `json:"stage,omitempty"`
}

type libraryItem struct {
	track
	Stage string `json:"stage,omitempty"`
	Error string `json:"error,omitempty"`
}

func (app application) generationRoutes(handle func(string, http.HandlerFunc)) {
	var mu sync.Mutex
	var active string
	jobs := make(map[string]generationJob)
	var order []string
	handle("GET /api/library", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("includeJobs") != "1" {
			items, err := app.library()
			respond(w, items, err)
			return
		}
		// Read job state before disk so a track saved during the request wins
		// over its pending row and the client sees a single copy.
		mu.Lock()
		pending := make(map[string]libraryItem, len(jobs))
		for id, job := range jobs {
			if !job.Done || job.Error != "" {
				pending[id] = libraryItem{track: job.Track, Stage: job.Stage, Error: job.Error}
			}
		}
		mu.Unlock()
		saved, err := app.library()
		if err != nil {
			respond(w, nil, err)
			return
		}
		items := make([]libraryItem, 0, len(saved)+len(pending))
		for _, item := range saved {
			items = append(items, libraryItem{track: item})
			delete(pending, item.ID)
		}
		for _, item := range pending {
			items = append(items, item)
		}
		respond(w, items, nil)
	})
	handle("POST /api/duration", func(w http.ResponseWriter, r *http.Request) {
		var song generation
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 128<<10)).Decode(&song); err != nil {
			respond(w, nil, errors.New("invalid duration request"))
			return
		}
		respond(w, lyricDuration(song.Lyrics, song.BPM), nil)
	})
	handle("POST /api/generate", func(w http.ResponseWriter, r *http.Request) {
		var song generation
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 128<<10)).Decode(&song); err != nil {
			respond(w, nil, errors.New("invalid generation request"))
			return
		}
		payload, err := song.acePayload()
		if err != nil {
			respond(w, nil, err)
			return
		}
		item, err := newTrack(song.Title, "wav")
		if err != nil {
			respond(w, nil, err)
			return
		}
		mu.Lock()
		if active != "" {
			job := jobs[active]
			mu.Unlock()
			respond(w, job, nil)
			return
		}
		job := generationJob{ID: item.ID, Track: item, Stage: "Checking the generation engine."}
		active = job.ID
		jobs[job.ID] = job
		order = append(order, job.ID)
		if len(order) > 8 {
			delete(jobs, order[0])
			order = order[1:]
		}
		mu.Unlock()
		go func(job generationJob) {
			ctx, cancel := context.WithTimeout(context.Background(), 50*time.Minute)
			defer cancel()
			err := app.generate(ctx, payload, job.Track, func(stage string) {
				if job.Stage == stage {
					return
				}
				job.Stage = stage
				mu.Lock()
				jobs[job.ID] = job
				mu.Unlock()
			})
			job.Done = true
			job.Stage = ""
			if err != nil {
				job.Error = err.Error()
			}
			mu.Lock()
			defer mu.Unlock()
			jobs[job.ID] = job
			active = ""
		}(job)
		respond(w, job, nil)
	})
	handle("GET /api/generate/{id}", func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		job, ok := jobs[r.PathValue("id")]
		mu.Unlock()
		if !ok {
			http.NotFound(w, r)
			return
		}
		respond(w, job, nil)
	})
}
