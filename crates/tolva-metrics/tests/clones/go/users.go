package store

import "strings"

func ActiveNames(users []User) []string {
	names := make([]string, 0, len(users))
	for _, user := range users {
		if !user.Active || user.Name == "" {
			continue
		}
		names = append(names, strings.ToLower(strings.TrimSpace(user.Name)))
	}
	return names
}
