package database

import (
	"context"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type txKey struct{}

// txMaxAttempts adalah jumlah maksimum percobaan transaksi, termasuk percobaan
// pertama, untuk mengulang error serialization/deadlock PostgreSQL.
const txMaxAttempts = 3

type TxManager struct {
	pool *pgxpool.Pool
}

func NewTxManager(pool *pgxpool.Pool) *TxManager {
	return &TxManager{pool: pool}
}

// WithinTransaction menjalankan fn dalam satu transaksi. Bila dipanggil dari
// dalam transaksi yang sudah ada (nested), fn langsung dijalankan memakai
// transaksi tersebut. Transaksi diulang otomatis pada error serialization/
// deadlock (40001/40P01), dan selalu di-rollback saat fn panic.
func (m *TxManager) WithinTransaction(ctx context.Context, fn func(context.Context) error) error {
	if TxFromContext(ctx) != nil {
		return fn(ctx)
	}
	return RunWithRetry(ctx, txMaxAttempts, func(ctx context.Context) error {
		return m.runTx(ctx, fn)
	})
}

func (m *TxManager) runTx(ctx context.Context, fn func(context.Context) error) error {
	tx, err := m.pool.Begin(ctx)
	if err != nil {
		return err
	}
	// Jaminan pelepasan transaksi: bila fn panic, rollback lalu teruskan panic
	// ke middleware Recover agar koneksi tidak menggantung di pool.
	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback(ctx)
			panic(p)
		}
	}()

	txCtx := context.WithValue(ctx, txKey{}, tx)
	if err := fn(txCtx); err != nil {
		_ = tx.Rollback(ctx)
		return err
	}
	return tx.Commit(ctx)
}

func TxFromContext(ctx context.Context) pgx.Tx {
	tx, _ := ctx.Value(txKey{}).(pgx.Tx)
	return tx
}
