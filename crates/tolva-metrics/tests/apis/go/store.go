package store

type Store struct{}

func Open(path string, retries, timeout int) (*Store, error) {
	return &Store{}, nil
}

func (s *Store) Get(key string) ([]byte, bool) {
	return nil, false
}

func (s Store) Keys(prefix string, keys ...string) []string {
	return keys
}

func close(s *Store) {}

func Apply(func(int) int, int) {}
