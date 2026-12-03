package store

import "strings"

func AdminNames(users []User) []string {
	names := make([]string, 0, len(users))
	for _, user := range users {
		if !user.Active || user.Name == "" {
			continue
		}
		names = append(names, strings.ToLower(strings.TrimSpace(user.Name)))
	}
	return names
}

func IsAdmin(user User) bool { return user.Role == "admin" }
