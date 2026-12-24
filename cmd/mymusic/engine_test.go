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
		if err := ensureEngine(ctx, settings, launch); err != nil {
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
	})
	if err == nil || err.Error() != "ACE-Step connection check: service returned HTTP 401" {
		t.Fatalf("unexpected connection error: %v", err)
	}
}

func TestEnsureEngineReportsMissingLauncher(t *testing.T) {
	server := httptest.NewServer(http.NotFoundHandler())
	server.Close()
	missing := errors.New("launcher missing")
	err := ensureEngine(t.Context(), engineSettings{Engine: server.URL}, func() error { return missing })
	if !errors.Is(err, missing) {
		t.Fatalf("expected launcher error, got %v", err)
	}
}
