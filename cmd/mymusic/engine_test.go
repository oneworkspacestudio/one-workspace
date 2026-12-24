package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func TestEnsureEngineStartsAndWaits(t *testing.T) {
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	address := listener.Addr().String()
	listener.Close()
	settings := engineSettings{Engine: "http://" + address, ACEKey: "fixture-key"}
	var requests atomic.Int32
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/health" || r.Header.Get("Authorization") != "Bearer fixture-key" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		if requests.Add(1) == 1 {
			w.WriteHeader(http.StatusServiceUnavailable)
			return
		}
		fmt.Fprint(w, `{"data":{"status":"ok"}}`)
	})}
	t.Cleanup(func() { server.Close() })
	launches := 0
	launch := func() error {
		launches++
		listener, err := net.Listen("tcp4", address)
		if err != nil {
			return err
		}
		go server.Serve(listener)
		return nil
	}
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	for range 2 {
		if err := ensureEngine(ctx, settings, launch, func(string) {}); err != nil {
			t.Fatal(err)
		}
	}
	if launches != 1 {
		t.Fatalf("started engine %d times, want 1", launches)
	}
}

func TestEnsureEngineDoesNotStartOverListeningService(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusUnauthorized)
	}))
	defer server.Close()
	err := ensureEngine(t.Context(), engineSettings{Engine: server.URL}, func() error {
		t.Fatal("attempted to launch over a listening service")
		return nil
	}, func(string) {})
	if err == nil || err.Error() != "ACE-Step connection check: service returned HTTP 401" {
		t.Fatalf("unexpected connection error: %v", err)
	}
}

func TestEnsureEngineReportsMissingLauncher(t *testing.T) {
	server := httptest.NewServer(http.NotFoundHandler())
	server.Close()
	missing := errors.New("launcher missing")
	err := ensureEngine(t.Context(), engineSettings{Engine: server.URL}, func() error { return missing }, func(string) {})
	if !errors.Is(err, missing) {
		t.Fatalf("expected launcher error, got %v", err)
	}
}

func TestEnsureEngineReportsProgressFromRunningLauncher(t *testing.T) {
	var checks atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch checks.Add(1) {
		case 1:
			fmt.Fprint(w, `{"data":{"status":"starting","message":"Restarting Flash automatically."}}`)
		case 2:
			fmt.Fprint(w, `{"data":{"status":"starting","message":"Loading the Flash language model."}}`)
		default:
			fmt.Fprint(w, `{"data":{"status":"ok"}}`)
		}
	}))
	defer server.Close()
	var stages []string
	err := ensureEngine(t.Context(), engineSettings{Engine: server.URL}, func() error {
		t.Fatal("attempted to start a second launcher")
		return nil
	}, func(stage string) { stages = append(stages, stage) })
	if err != nil || len(stages) != 2 || stages[0] != "Restarting Flash automatically." || stages[1] != "Loading the Flash language model." {
		t.Fatalf("stages %q, error %v", stages, err)
	}
}
