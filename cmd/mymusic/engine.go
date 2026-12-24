package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func engineHealth(ctx context.Context, settings engineSettings) error {
	ctx, cancel := context.WithTimeout(ctx, 2500*time.Millisecond)
	defer cancel()
	var health aceResponse[struct{ Status string }]
	if err := query(ctx, settings.Engine+"/health", settings.ACEKey, nil, &health); err != nil {
		return err
	}
	if health.Data.Status != "ok" {
		return errors.New("the health endpoint did not report readiness")
	}
	return nil
}

func ensureEngine(ctx context.Context, settings engineSettings, launch func() error) error {
	err := engineHealth(ctx, settings)
	if err == nil {
		return nil
	}
	// A listening backend may be misconfigured. Starting another process on its
	// port would hide the original error and could needlessly load the GPU.
	if !engineConnectionRefused(err) {
		return fmt.Errorf("ACE-Step connection check: %w", err)
	}
	if err := launch(); err != nil {
		return fmt.Errorf("could not start ACE-Step: %w", err)
	}

	startup, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-startup.Done():
			if ctx.Err() != nil {
				return ctx.Err()
			}
			return errors.New("ACE-Step did not become ready within 5 minutes. Check the ACE-Step for Vuno launcher and its log, then try again.")
		case <-ticker.C:
			if engineHealth(startup, settings) == nil {
				return nil
			}
		}
	}
}
