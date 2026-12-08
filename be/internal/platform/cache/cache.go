package cache

import (
	"context"
	"encoding/json"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"
)

// Cache adalah helper cache-aside di atas Redis untuk data yang jarang berubah.
type Cache struct {
	client *redis.Client
	group  singleflight.Group
}

// NewCache mengembalikan Cache; bila client nil, kembalikan nil (caching nonaktif).
func NewCache(client *redis.Client) *Cache {
	if client == nil {
		return nil
	}
	return &Cache{client: client}
}

func (c *Cache) enabled() bool { return c != nil && c.client != nil }

// Aside menerapkan cache-aside: ambil dari Redis; bila miss, panggil load lalu
// simpan hasilnya dengan TTL. Nil-safe: bila cache nonaktif, langsung panggil load.
// singleflight mencegah banyak request mengisi cache yang sama bersamaan.
func Aside[T any](ctx context.Context, c *Cache, key string, ttl time.Duration, load func(context.Context) (T, error)) (T, error) {
	if !c.enabled() {
		return load(ctx)
	}
	if v, ok := get[T](c, ctx, key); ok {
		return v, nil
	}
	value, err, _ := c.group.Do(key, func() (any, error) {
		if v, ok := get[T](c, ctx, key); ok {
			return v, nil
		}
		v, err := load(ctx)
		if err != nil {
			return v, err
		}
		set(c, ctx, key, v, ttl)
		return v, nil
	})
	if err != nil {
		var zero T
		return zero, err
	}
	return value.(T), nil
}

// Del menghapus key (dipakai untuk invalidasi setelah write). Nil-safe.
func (c *Cache) Del(ctx context.Context, keys ...string) {
	if !c.enabled() || len(keys) == 0 {
		return
	}
	_ = c.client.Del(ctx, keys...).Err()
}

func get[T any](c *Cache, ctx context.Context, key string) (T, bool) {
	var zero T
	raw, err := c.client.Get(ctx, key).Bytes()
	if err != nil {
		return zero, false
	}
	var v T
	if err := json.Unmarshal(raw, &v); err != nil {
		return zero, false
	}
	return v, true
}

func set[T any](c *Cache, ctx context.Context, key string, value T, ttl time.Duration) {
	raw, err := json.Marshal(value)
	if err != nil {
		return
	}
	_ = c.client.Set(ctx, key, raw, ttl).Err()
}
