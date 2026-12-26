package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

type engineHealth struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}

func readEngineHealth(ctx context.Context, settings engineSettings) (engineHealth, error) {
	ctx, cancel := context.WithTimeout(ctx, 2500*time.Millisecond)
	defer cancel()
	var health aceResponse[engineHealth]
	err := query(ctx, settings.Engine+"/health", settings.ACEKey, nil, &health)
	return health.Data, err
}

func ensureEngine(ctx context.Context, settings engineSettings, launch func() error, progress func(string)) error {
	health, err := readEngineHealth(ctx, settings)
	stage := "Waiting for the local engine launcher."
	if err != nil {
		if !engineConnectionRefused(err) {
			return fmt.Errorf("ACE-Step connection check: %w", err)
		}
		if err := launch(); err != nil {
			return fmt.Errorf("Could not start the local generation engine: %w", err)
		}
	} else if health.Status != "ok" && health.Status != "starting" && health.Status != "failed" {
		return errors.New("The local generation engine responded without reporting its readiness.")
	}

	started := time.Now()
	deadline := started.Add(5 * time.Minute)
	lastResponse := started
	observedStartup := false
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		if err == nil {
			lastResponse = time.Now()
			switch health.Status {
			case "ok":
				return nil
			case "failed":
				if health.Message != "" {
					return errors.New(health.Message)
				}
				return errors.New("The local generation engine reported a startup failure.")
			case "starting":
				observedStartup = true
				deadline = started.Add(20 * time.Minute)
				if health.Message != "" {
					stage = health.Message
				}
			}
		} else if observedStartup && time.Since(lastResponse) > 30*time.Second {
			return fmt.Errorf("The local engine stopped responding during startup. Last update: %s", stage)
		}
		progress(stage)
		if time.Now().After(deadline) {
			return fmt.Errorf("The local engine at %s did not become ready after %s. Last update: %s Check the ACE-Step for Vuno launcher log.",
				settings.Engine, deadline.Sub(started).Round(time.Minute), stage)
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
			health, err = readEngineHealth(ctx, settings)
		}
	}
}
