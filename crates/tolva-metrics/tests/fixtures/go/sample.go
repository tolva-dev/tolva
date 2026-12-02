// Package sample is a fixture for the golden tests.
package sample

import "strings"

/*
Grade picks a label for a score.
*/
func Grade(score int, curve bool) string {
	if score > 90 {
		return "A"
	} else if score > 80 {
		return "B"
	} else if curve && score > 50 {
		return "C"
	}
	return "D"
}

type Store struct {
	items map[string]string
}

func (s *Store) Lookup(key string, fallback string) string {
	for k, v := range s.items {
		switch {
		case k == key:
			return v
		case strings.HasPrefix(k, key) || strings.HasSuffix(k, key):
			return v
		default:
			continue
		}
	}
	return fallback
}

func Apply(values []int) []int {
	double := func(v int) int {
		if v < 0 {
			return 0
		}
		return v * 2
	}
	out := make([]int, 0, len(values))
	for _, v := range values {
		out = append(out, double(v))
	}
	return out
}
