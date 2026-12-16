//go:build integration

package asesmenjarakjauh_test

// Uji integrasi hash batas gerakan terhadap PostgreSQL nyata (T18).
//
// Uji unit membuktikan kanonisasi deterministik. Yang HANYA bisa dibuktikan
// terhadap DB nyata:
//   - hash benar-benar tersimpan bersama dokumen kanoniknya;
//   - constraint menolak hash tanpa dokumen dan sebaliknya;
//   - hash historis tidak berubah setelah run baru ditulis;
//   - hash tetap terbaca setelah koneksi baru (setara restart aplikasi).
//
// CATATAN PENTING tentang kebersihan data:
// `remote_assessment_ai_runs` bersifat append-only -- trigger
// `trg_raa_ai_runs_tetap` menolak UPDATE dan DELETE. Karena itu uji di sini
// TIDAK membersihkan dirinya dengan DELETE (upaya itu gagal dan meninggalkan
// baris uji). Semua uji kecuali satu berjalan di dalam transaksi yang
// di-rollback. Uji keterbacaan-setelah-restart memang harus COMMIT (data
// transaksi yang belum commit tidak terlihat oleh koneksi lain), dan barisnya
// sengaja dibiarkan: itulah perilaku tabel audit yang benar.
//
// Jalankan dengan TEST_POSTGRES_DSN dan -tags integration.

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"sync/atomic"
	"testing"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"

	"lsp/internal/features/asesmenjarakjauh/domain"
)

func dsnUji(t *testing.T) string {
	t.Helper()
	dsn := os.Getenv("TEST_POSTGRES_DSN")
	if dsn == "" {
		t.Skip("TEST_POSTGRES_DSN tidak diset")
	}
	return dsn
}

// querier adalah irisan metode yang dipakai bersama oleh *sql.DB dan *sql.Tx,
// supaya helper bisa dipakai di dalam maupun di luar transaksi.
type querier interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// bukaTx membuka koneksi dan memulai transaksi yang SELALU di-rollback.
func bukaTx(t *testing.T) *sql.Tx {
	t.Helper()
	db := bukaDB(t)
	tx, err := db.BeginTx(context.Background(), nil)
	if err != nil {
		t.Fatalf("mulai transaksi: %v", err)
	}
	t.Cleanup(func() { _ = tx.Rollback() })
	return tx
}

func bukaDB(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("pgx", dsnUji(t))
	if err != nil {
		t.Fatalf("buka DB: %v", err)
	}
	if err := db.PingContext(context.Background()); err != nil {
		t.Fatalf("ping DB: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

// buatJobUji membuat job uji minimal dan mengembalikan ID-nya.
func buatJobUji(t *testing.T, q querier, suffix string) string {
	t.Helper()
	return buatJobUjiUnik(t, q, suffix, false)
}

// buatJobUjiUnik membuat job uji; unik=true bila uji akan COMMIT.
//
// Uji yang commit meninggalkan job (baris audit tidak bisa dihapus), jadi ID
// dari suffix tetap akan bentrok pada jalan berikutnya. ID unik menjaga uji
// bisa dijalankan berulang tanpa membersihkan data audit.
func buatJobUjiUnik(t *testing.T, q querier, suffix string, unik bool) string {
	t.Helper()
	id := "t18job" + suffix
	if unik {
		id = fmt.Sprintf("t18%s%d", suffix, time.Now().UnixNano()%1e12)
	}

	// application_id punya foreign key ke certification_applications, jadi
	// nilainya TIDAK bisa dikarang: uji memakai application_id yang sudah ada
	// di DB. Bila tidak ada, uji dilewati dengan alasan yang jelas -- lebih
	// baik terlihat dilewati daripada membuat baris induk palsu.
	var appID, userID string
	err := q.QueryRowContext(context.Background(), `
		SELECT application_id, user_id FROM remote_assessment_jobs
		WHERE application_id IS NOT NULL LIMIT 1`).Scan(&appID, &userID)
	if err != nil {
		t.Skipf("tidak ada application_id acuan di DB (%v)", err)
	}

	// Kolom mengikuti skema sebenarnya: status memakai enum HURUF BESAR, dan
	// ck_remote_jobs_batas menuntut mode manual disertai batas_object_key.
	_, err = q.ExecContext(context.Background(), `
		INSERT INTO remote_assessment_jobs
			(id, application_id, user_id, object_key, status,
			 segmentation_mode, declared_series, batas_object_key)
		VALUES ($1, $2, $3, $4, 'PROCESSING', 'manual', 'seri4', $5)`,
		id, appID, userID, "uji/t18/"+suffix+".mp4", "uji/t18/"+suffix+"-batas.csv")
	if err != nil {
		t.Fatalf("buat job: %v", err)
	}
	return id
}

func gerakanUji(label string, s, e int) domain.AnalyzedMovement {
	return domain.AnalyzedMovement{
		MovementID:     label,
		Kind:           domain.KindGerakan,
		StartFrame:     s,
		EndFrame:       e,
		StartS:         float64(s) / 30,
		EndS:           float64(e) / 30,
		BoundarySource: domain.BoundaryVerified,
	}
}

type barisRun struct {
	BatasSHA256  *string
	BatasKanonik []byte
	KanonikVer   *int
	BatasSumber  *string
	MovementsSHA string
}

func bacaRun(t *testing.T, q querier, jobID string) barisRun {
	t.Helper()
	var r barisRun
	err := q.QueryRowContext(context.Background(), `
		SELECT batas_sha256, batas_kanonik, batas_kanonik_version, batas_sumber, movements_sha256
		FROM remote_assessment_ai_runs WHERE job_id = $1 ORDER BY run_seq DESC LIMIT 1`,
		jobID).Scan(&r.BatasSHA256, &r.BatasKanonik, &r.KanonikVer, &r.BatasSumber, &r.MovementsSHA)
	if err != nil {
		t.Fatalf("baca run job %s: %v", jobID, err)
	}
	return r
}

// sisipRun memasukkan satu baris run.
//
// `id` harus disediakan (skema tidak punya default): dibuat aplikasi.
// ai_result dan ai_evidence NOT NULL, jadi diisi walaupun uji ini tidak
// memeriksanya.
func sisipRun(t *testing.T, q querier, jobID string, hash *string, kanonik []byte, ver *int, sumber *string) error {
	t.Helper()
	_, err := q.ExecContext(context.Background(), `
		INSERT INTO remote_assessment_ai_runs
			(id, job_id, run_seq, movements_json, movements_sha256, batas_sha256,
			 batas_kanonik, batas_kanonik_version, batas_sumber, engine_version,
			 ai_result, ai_evidence)
		VALUES ($7, $1::varchar,
		        COALESCE((SELECT max(run_seq)+1 FROM remote_assessment_ai_runs
		                  WHERE job_id = $1::varchar), 1),
		        '{"movements":[]}'::jsonb, $2, $3, $4::jsonb, $5, $6, 'uji-t18',
		        '{"status":"completed"}'::jsonb, '[]'::jsonb)`,
		jobID, repeatHex("cd"), hash, kanonik, ver, sumber, idRunBaru())
	return err
}

// idRunBaru menghasilkan ID unik untuk baris run.
func idRunBaru() string {
	n := atomic.AddUint64(&seqRun, 1)
	return fmt.Sprintf("t18run%d%08x", time.Now().UnixNano()%1e9, n)
}

var seqRun uint64

func repeatHex(pair string) string {
	out := make([]byte, 0, 64)
	for len(out) < 64 {
		out = append(out, []byte(pair)...)
	}
	return string(out[:64])
}

// TestHashBatasTersimpanBersamaDokumen: hash dan dokumen kanonik masuk DB
// bersama, dan dokumen itu benar-benar menghasilkan hash yang sama saat
// dihitung ulang dari isi DB.
func TestHashBatasTersimpanBersamaDokumen(t *testing.T) {
	tx := bukaTx(t)
	jobID := buatJobUji(t, tx, "a")

	mv := []domain.AnalyzedMovement{
		gerakanUji("s4_g1", 0, 30),
		gerakanUji("s4_g2", 30, 60),
	}
	hash, doc, err := domain.BatasSHA256DariMovements(mv)
	if err != nil {
		t.Fatalf("hash: %v", err)
	}
	raw, _ := doc.Bytes()
	ver := doc.Version
	sumber := "manual"

	if err := sisipRun(t, tx, jobID, &hash, raw, &ver, &sumber); err != nil {
		t.Fatalf("sisip run: %v", err)
	}

	r := bacaRun(t, tx, jobID)
	if r.BatasSHA256 == nil || *r.BatasSHA256 != hash {
		t.Fatalf("hash tersimpan = %v, mau %s", r.BatasSHA256, hash)
	}
	if len(r.BatasKanonik) == 0 {
		t.Fatal("dokumen kanonik tidak tersimpan")
	}
	if r.KanonikVer == nil || *r.KanonikVer != domain.KanonBatasVersion {
		t.Fatalf("versi kanonik tersimpan = %v", r.KanonikVer)
	}
	if r.BatasSumber == nil || *r.BatasSumber != "manual" {
		t.Fatalf("batas_sumber tersimpan = %v", r.BatasSumber)
	}

	// Verifikasi ulang dari isi DB: dokumen yang tersimpan harus menghasilkan
	// hash yang tersimpan. Inilah yang membuat hash bisa DIPERIKSA, bukan
	// hanya dipercaya.
	var dariDB domain.KanonBatasDokumen
	if err := json.Unmarshal(r.BatasKanonik, &dariDB); err != nil {
		t.Fatalf("urai dokumen kanonik dari DB: %v", err)
	}
	hashUlang, err := dariDB.SHA256()
	if err != nil {
		t.Fatalf("hash ulang: %v", err)
	}
	if hashUlang != hash {
		t.Fatalf("hash dari dokumen DB = %s, hash tersimpan = %s", hashUlang, hash)
	}
}

// sisipDitolak menjalankan sisip di dalam SAVEPOINT.
//
// Di Postgres, satu galat membatalkan seluruh transaksi. Tanpa savepoint,
// uji negatif akan menggagalkan transaksi bersama dan membuat sisa uji tidak
// bisa berjalan -- yang terbaca sebagai "uji rusak", bukan "constraint bekerja".
func sisipDitolak(t *testing.T, tx *sql.Tx, jobID string, hash *string, kanonik []byte, ver *int, sumber *string) error {
	t.Helper()
	ctx := context.Background()
	if _, err := tx.ExecContext(ctx, "SAVEPOINT uji_tolak"); err != nil {
		t.Fatalf("savepoint: %v", err)
	}
	err := sisipRun(t, tx, jobID, hash, kanonik, ver, sumber)
	if _, rbErr := tx.ExecContext(ctx, "ROLLBACK TO SAVEPOINT uji_tolak"); rbErr != nil {
		t.Fatalf("rollback savepoint: %v", rbErr)
	}
	return err
}

// TestConstraintMenolakHashTanpaDokumen: hash tanpa dokumen tidak bisa
// diverifikasi, jadi DB harus menolaknya.
func TestConstraintMenolakHashTanpaDokumen(t *testing.T) {
	tx := bukaTx(t)
	jobID := buatJobUji(t, tx, "b")

	hash := repeatHex("ab")
	if err := sisipDitolak(t, tx, jobID, &hash, nil, nil, nil); err == nil {
		t.Fatal("hash tanpa dokumen kanonik diterima; constraint tidak bekerja")
	}
}

// TestConstraintMenolakDokumenTanpaHash: dokumen tanpa hash tidak mengikat
// apa pun.
func TestConstraintMenolakDokumenTanpaHash(t *testing.T) {
	tx := bukaTx(t)
	jobID := buatJobUji(t, tx, "c")

	raw := []byte(`{"version":1,"unit":"gerakan","movements":[{"idx":0,"movement_id":"a","start_frame":0,"end_frame":10,"boundary_source":"VERIFIED"}]}`)
	ver := 1
	if err := sisipDitolak(t, tx, jobID, nil, raw, &ver, nil); err == nil {
		t.Fatal("dokumen tanpa hash diterima; constraint tidak bekerja")
	}
}

// TestConstraintMenolakHashKapital: constraint format (`^[0-9a-f]{64}$`)
// menolak huruf kapital, sehingga hash tersimpan selalu bisa dibandingkan
// langsung dengan hasil hitung ulang.
func TestConstraintMenolakHashKapital(t *testing.T) {
	tx := bukaTx(t)
	jobID := buatJobUji(t, tx, "d")

	raw := []byte(`{"version":1,"unit":"gerakan","movements":[{"idx":0,"movement_id":"a","start_frame":0,"end_frame":10,"boundary_source":"VERIFIED"}]}`)
	ver := 1
	kapital := "AB" + repeatHex("cd")[2:]
	if err := sisipDitolak(t, tx, jobID, &kapital, raw, &ver, nil); err == nil {
		t.Fatal("hash huruf kapital diterima")
	}
}

// TestHashHistorisTidakBerubah: menulis run baru dengan batas berbeda tidak
// boleh mengubah hash run lama. Tanpa ini, jejak audit bisa ditimpa.
func TestHashHistorisTidakBerubah(t *testing.T) {
	tx := bukaTx(t)
	jobID := buatJobUji(t, tx, "e")

	mvLama := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)}
	hashLama, docLama, err := domain.BatasSHA256DariMovements(mvLama)
	if err != nil {
		t.Fatalf("hash lama: %v", err)
	}
	rawLama, _ := docLama.Bytes()
	ver := docLama.Version
	if err := sisipRun(t, tx, jobID, &hashLama, rawLama, &ver, nil); err != nil {
		t.Fatalf("sisip run lama: %v", err)
	}

	// Run baru dengan batas berbeda.
	mvBaru := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 45)}
	hashBaru, docBaru, err := domain.BatasSHA256DariMovements(mvBaru)
	if err != nil {
		t.Fatalf("hash baru: %v", err)
	}
	rawBaru, _ := docBaru.Bytes()
	if err := sisipRun(t, tx, jobID, &hashBaru, rawBaru, &ver, nil); err != nil {
		t.Fatalf("sisip run baru: %v", err)
	}
	if hashBaru == hashLama {
		t.Fatal("batas berbeda menghasilkan hash sama")
	}

	// Run lama (run_seq terkecil) harus tetap memuat hash lamanya.
	var hashTersimpan string
	err = tx.QueryRowContext(context.Background(), `
		SELECT batas_sha256 FROM remote_assessment_ai_runs
		WHERE job_id = $1 ORDER BY run_seq ASC LIMIT 1`, jobID).Scan(&hashTersimpan)
	if err != nil {
		t.Fatalf("baca run lama: %v", err)
	}
	if hashTersimpan != hashLama {
		t.Fatalf("hash historis berubah: %s -> %s", hashLama, hashTersimpan)
	}
}

// TestHashTerbacaSetelahKoneksiBaru: hash tetap terbaca lewat koneksi baru,
// setara restart aplikasi. Hash yang hanya hidup di memori tidak memenuhi
// klaim audit.
//
// Uji ini satu-satunya yang COMMIT: data transaksi yang belum commit tidak
// terlihat oleh koneksi lain, sehingga menguji "terbaca setelah restart"
// tanpa commit tidak membuktikan apa pun. Baris yang tertinggal disengaja --
// tabel audit memang append-only.
func TestHashTerbacaSetelahKoneksiBaru(t *testing.T) {
	db := bukaDB(t)
	ctx := context.Background()

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("mulai transaksi: %v", err)
	}
	jobID := buatJobUjiUnik(t, tx, "f", true)

	mv := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)}
	hash, doc, _ := domain.BatasSHA256DariMovements(mv)
	raw, _ := doc.Bytes()
	ver := doc.Version
	if err := sisipRun(t, tx, jobID, &hash, raw, &ver, nil); err != nil {
		_ = tx.Rollback()
		t.Fatalf("sisip: %v", err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatalf("commit: %v", err)
	}
	_ = db.Close()

	// Koneksi baru: mensimulasikan proses aplikasi yang di-restart.
	db2 := bukaDB(t)

	// Run tidak bisa dihapus (trigger immutability), dan itu memang perilaku
	// yang benar untuk tabel audit. Yang bisa ditandai adalah job-nya: diberi
	// status FAILED dengan penanda uji supaya tidak terlihat seperti job macet
	// di daftar operasional.
	if _, err := db2.ExecContext(ctx,
		`UPDATE remote_assessment_jobs SET status = 'FAILED',
		 error_message = 'baris uji integrasi T18 (run sengaja dipertahankan)'
		 WHERE id = $1`, jobID); err != nil {
		t.Logf("tandai job uji: %v", err)
	}
	r := bacaRun(t, db2, jobID)
	if r.BatasSHA256 == nil || *r.BatasSHA256 != hash {
		t.Fatalf("hash setelah koneksi baru = %v, mau %s", r.BatasSHA256, hash)
	}
}

// TestModeManualDanProposeTersimpanTerpisah: dua mode menghasilkan hash
// berbeda untuk rentang frame yang sama, dan sumbernya tercatat.
func TestModeManualDanProposeTersimpanTerpisah(t *testing.T) {
	tx := bukaTx(t)
	jobManual := buatJobUji(t, tx, "g")
	jobPropose := buatJobUji(t, tx, "h")

	manual := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)}
	propose := []domain.AnalyzedMovement{gerakanUji("s4_g1", 0, 30)}
	propose[0].BoundarySource = domain.BoundaryProposed

	hManual, dManual, _ := domain.BatasSHA256DariMovements(manual)
	hPropose, dPropose, _ := domain.BatasSHA256DariMovements(propose)
	if hManual == hPropose {
		t.Fatal("manual dan propose menghasilkan hash sama")
	}

	rawM, _ := dManual.Bytes()
	rawP, _ := dPropose.Bytes()
	ver := dManual.Version
	srcM, srcP := "manual", "propose"
	if err := sisipRun(t, tx, jobManual, &hManual, rawM, &ver, &srcM); err != nil {
		t.Fatalf("sisip manual: %v", err)
	}
	if err := sisipRun(t, tx, jobPropose, &hPropose, rawP, &ver, &srcP); err != nil {
		t.Fatalf("sisip propose: %v", err)
	}

	rM := bacaRun(t, tx, jobManual)
	rP := bacaRun(t, tx, jobPropose)
	if rM.BatasSumber == nil || *rM.BatasSumber != "manual" {
		t.Fatalf("sumber manual = %v", rM.BatasSumber)
	}
	if rP.BatasSumber == nil || *rP.BatasSumber != "propose" {
		t.Fatalf("sumber propose = %v", rP.BatasSumber)
	}
	if *rM.BatasSHA256 == *rP.BatasSHA256 {
		t.Fatal("hash dua mode sama di DB")
	}
}

// TestBatasSumberNilaiAsingDitolak memastikan kolom batas_sumber hanya menerima
// dua nilai yang berarti; nilai lain akan menyamarkan asal batas.
func TestBatasSumberNilaiAsingDitolak(t *testing.T) {
	tx := bukaTx(t)
	jobID := buatJobUji(t, tx, "i")

	hash := repeatHex("ef")
	raw := []byte(`{"version":1,"unit":"gerakan","movements":[{"idx":0,"movement_id":"a","start_frame":0,"end_frame":10,"boundary_source":"VERIFIED"}]}`)
	ver := 1
	asing := "campuran"
	if err := sisipDitolak(t, tx, jobID, &hash, raw, &ver, &asing); err == nil {
		t.Fatal("batas_sumber asing diterima")
	}
}

// TestHashUlangDariSeluruhRunNyata menghitung ulang hash semua run yang punya
// dokumen kanonik di DB dan membandingkannya dengan hash tersimpan.
//
// Ini pemeriksaan integritas atas data PRODUKSI, bukan data uji: bila ada baris
// yang hash-nya tidak cocok dengan dokumennya, jejak auditnya tidak bisa
// diandalkan dan kita perlu tahu.
func TestHashUlangDariSeluruhRunNyata(t *testing.T) {
	db := bukaDB(t)
	rows, err := db.QueryContext(context.Background(), `
		SELECT id, batas_sha256, batas_kanonik
		FROM remote_assessment_ai_runs
		WHERE batas_sha256 IS NOT NULL AND batas_kanonik IS NOT NULL`)
	if err != nil {
		t.Fatalf("query run: %v", err)
	}
	defer rows.Close()

	diperiksa, cocok := 0, 0
	for rows.Next() {
		var id, hash string
		var kanonik []byte
		if err := rows.Scan(&id, &hash, &kanonik); err != nil {
			t.Fatalf("scan: %v", err)
		}
		diperiksa++
		var doc domain.KanonBatasDokumen
		if err := json.Unmarshal(kanonik, &doc); err != nil {
			t.Errorf("run %s: dokumen kanonik tidak bisa diurai: %v", id, err)
			continue
		}
		h, err := doc.SHA256()
		if err != nil {
			t.Errorf("run %s: hash ulang gagal: %v", id, err)
			continue
		}
		if h != hash {
			t.Errorf("run %s: hash tersimpan %s != hash dokumen %s", id, hash, h)
			continue
		}
		cocok++
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("iterasi: %v", err)
	}
	t.Logf("run dengan dokumen kanonik: %d, hash cocok: %d", diperiksa, cocok)
}
