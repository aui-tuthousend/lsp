package cache

import (
	"context"
	"strings"

	"github.com/redis/go-redis/v9"
)

type RedisClient struct {
	Client *redis.Client
}

// NewRedisClient membuat klien Redis. Bila addr berupa URL lengkap
// (redis:// atau rediss://), seluruh opsi (host, port, password, db, dan TLS)
// diambil dari URL tersebut. Selain itu addr diperlakukan sebagai host:port dan
// password/db diambil dari parameter terpisah.
func NewRedisClient(addr, password string, db int) (*RedisClient, error) {
	var opts *redis.Options
	if strings.HasPrefix(addr, "redis://") || strings.HasPrefix(addr, "rediss://") {
		parsed, err := redis.ParseURL(addr)
		if err != nil {
			return nil, err
		}
		opts = parsed
	} else {
		opts = &redis.Options{Addr: addr, Password: password, DB: db}
	}
	return &RedisClient{Client: redis.NewClient(opts)}, nil
}

func (r *RedisClient) Ping(ctx context.Context) error {
	return r.Client.Ping(ctx).Err()
}

func (r *RedisClient) Close() error {
	return r.Client.Close()
}
