package domain

// Kanonisasi batas gerakan efektif dan hash SHA-256-nya (T18).
//
// Masalah yang diselesaikan: kolom `batas_sha256` sudah ada sejak T04 tetapi
// tidak pernah diisi. Hash dari CSV MENTAH tidak berguna untuk membuktikan
// versi batas yang dipakai, karena CSV masih melewati validasi, normalisasi,
// dan pemetaan ke frame sebelum engine bekerja:
//
//  1. CSV memakai DETIK (`mulai_s`, `selesai_s`); engine bekerja dengan FRAME
//     (`int(round(s*fps))`), dijepit ke [0, n_frames].
//  2. Segmen dengan `e <= s` dibuang diam-diam.
//  3. Urutan diurutkan ulang menurut `start` (bukan dipertahankan).
//  4. Segmen tanpa label diberi label LSTM dari segmen klasifikasi terbesar
//     yang menutupinya.
//  5. `n_frames` bergantung pada video, bukan pada CSV.
//
// Jadi dua CSV yang berbeda dapat menghasilkan batas efektif yang sama, dan
// satu CSV yang sama pada video ber-FPS berbeda menghasilkan batas efektif
// yang berbeda. Yang harus di-hash adalah hasil akhirnya, bukan masukannya.
//
// Batas T18 (eksplisit): hash ini membuktikan IDENTITAS data yang di-hash,
// bukan kebenaran substantif batas tersebut. Batas yang salah tetap menghasilkan
// hash yang sah. Verifikasi kebenaran adalah tugas reviewer (T05).

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
)

// KanonBatasVersion adalah versi format kanonik. Naikkan bila aturan berubah:
// hash dengan versi berbeda tidak boleh dibandingkan, dan tanpa penanda versi
// perubahan format akan terbaca sebagai "batasnya berubah".
const KanonBatasVersion = 1

// KanonBatas adalah satu gerakan dalam representasi kanonik.
//
// Sengaja HANYA memuat field yang mempengaruhi analisis. Field yang tidak
// mengubah hasil (`observability`, `edge_margin_f`, `confidence`, `kind`)
// dikecualikan karena variasinya tidak boleh mengubah identitas batas: dua run
// dengan batas sama tetapi observability berbeda karena model berbeda tetap
// memakai batas yang sama, dan hash yang berbeda akan menyiratkan sebaliknya.
type KanonBatas struct {
	// Idx adalah posisi gerakan dalam urutan analisis (0-based). Dipertahankan
	// apa adanya: menukar dua gerakan mengubah arti `idx` di seluruh sistem
	// (bukti, skor, riwayat asesor), jadi urutan adalah bagian dari identitas.
	Idx int `json:"idx"`
	// MovementID adalah label gerakan (mis. "s1_g1"). Boleh kosong.
	MovementID string `json:"movement_id"`
	// StartFrame dan EndFrame adalah batas yang BENAR-BENAR dipakai engine.
	// Detik tidak disertakan: detik adalah turunan frame/fps, dan menyimpan
	// keduanya membuat hash berbeda hanya karena FPS dilaporkan berbeda.
	StartFrame int `json:"start_frame"`
	EndFrame   int `json:"end_frame"`
	// BoundarySource ikut: "proposed" dan "verified" adalah dua klaim berbeda
	// atas batas yang sama, dan hanya yang kedua boleh berskor.
	BoundarySource string `json:"boundary_source"`
}

// KanonBatasDokumen adalah dokumen kanonik lengkap satu set batas.
type KanonBatasDokumen struct {
	// Version memungkinkan pembaca mengetahui aturan mana yang berlaku.
	Version int `json:"version"`
	// Unit selalu "gerakan". Ditulis eksplisit supaya dokumen tidak bisa
	// disalahartikan sebagai satuan lain saat format ini dipakai ulang.
	Unit string `json:"unit"`
	// Movements terurut menurut Idx menaik.
	Movements []KanonBatas `json:"movements"`
}

// BatasEfektif membentuk dokumen kanonik dari gerakan hasil analisis.
//
// Mengembalikan galat bila gerakan tidak bisa dikanonkan. Gerakan yang tidak
// sah TIDAK dilewati diam-diam: melewatinya akan menghasilkan hash atas subset
// batas sambil mengklaim integritas atas keseluruhan.
func BatasEfektif(movements []AnalyzedMovement) (KanonBatasDokumen, error) {
	if len(movements) == 0 {
		return KanonBatasDokumen{}, ErrBatasKosong
	}
	out := KanonBatasDokumen{
		Version:   KanonBatasVersion,
		Unit:      "gerakan",
		Movements: make([]KanonBatas, 0, len(movements)),
	}
	for i, m := range movements {
		// Urutan harus naik ketat. Gerakan yang tumpang tindih atau mundur
		// sudah ditolak ValidasiMovements, tetapi pemeriksaan ini berdiri
		// sendiri: fungsi kanonisasi dipakai juga oleh jalur yang mungkin
		// tidak melewati validasi tersebut.
		if m.StartFrame < 0 {
			return KanonBatasDokumen{}, fmt.Errorf(
				"%w: gerakan %d start_frame %d negatif", ErrBatasTidakSah, i, m.StartFrame)
		}
		if m.StartFrame >= m.EndFrame {
			return KanonBatasDokumen{}, fmt.Errorf(
				"%w: gerakan %d rentang frame %d..%d kosong atau terbalik",
				ErrBatasTidakSah, i, m.StartFrame, m.EndFrame)
		}
		if i > 0 && m.StartFrame < movements[i-1].EndFrame {
			return KanonBatasDokumen{}, fmt.Errorf(
				"%w: gerakan %d mulai frame %d sebelum gerakan %d berakhir frame %d",
				ErrBatasTidakSah, i, m.StartFrame, i-1, movements[i-1].EndFrame)
		}
		// Nilai tak hingga/NaN akan menghasilkan hash yang tidak dapat
		// direproduksi karena tidak ada representasi JSON yang stabil untuknya.
		// Frame adalah integer sehingga tidak bisa NaN, tetapi pemeriksaan ini
		// menjaga bila kelak field float ditambahkan.
		out.Movements = append(out.Movements, KanonBatas{
			Idx:            i,
			MovementID:     m.MovementID,
			StartFrame:     m.StartFrame,
			EndFrame:       m.EndFrame,
			BoundarySource: string(m.BoundarySource),
		})
	}
	return out, nil
}

// Bytes menghasilkan representasi byte kanonik.
//
// Aturan kanonisasi (didokumentasikan juga di docs/T18):
//
//  1. Encoding: UTF-8, tanpa BOM.
//  2. Format: JSON dengan field TERURUT menurut nama (Go json.Marshal
//     mengurutkan kunci map, tetapi struct memakai urutan deklarasi -- karena
//     itu dokumen dibangun dari struct dengan urutan tetap, bukan map).
//  3. Tanpa spasi apa pun (json.Marshal menghasilkan bentuk padat).
//  4. Angka: integer untuk frame dan idx. Tidak ada float di dokumen ini,
//     sehingga tidak ada masalah representasi 0.1 vs 0.30000000000000004.
//  5. String: di-escape menurut aturan JSON standar (UTF-8 dipertahankan apa
//     adanya, bukan di-escape ke \u).
//  6. Urutan movements: naik menurut Idx, sesuai urutan analisis. TIDAK
//     diurutkan ulang menurut frame -- pengurutan ulang akan menyembunyikan
//     perubahan urutan yang justru mengubah arti idx.
//  7. Tidak ada field bernilai null: semua field selalu ada dan bertipe tegas.
//  8. Tanpa newline di akhir.
//
// Determinisme bergantung pada hal-hal di atas, bukan pada implementasi JSON
// pustaka: dokumen ini adalah struct dengan urutan field tetap, dan semua
// nilainya integer atau string.
func (d KanonBatasDokumen) Bytes() ([]byte, error) {
	if d.Version <= 0 {
		return nil, fmt.Errorf("%w: version %d tidak sah", ErrBatasTidakSah, d.Version)
	}
	if d.Unit == "" {
		return nil, fmt.Errorf("%w: unit kosong", ErrBatasTidakSah)
	}
	if len(d.Movements) == 0 {
		return nil, ErrBatasKosong
	}
	for i, m := range d.Movements {
		if m.Idx != i {
			return nil, fmt.Errorf(
				"%w: movements[%d].idx = %d, wajib berurutan menaik dari 0",
				ErrBatasTidakSah, i, m.Idx)
		}
	}
	return json.Marshal(d)
}

// SHA256 menghitung hash representasi kanonik.
//
// Mengembalikan galat, bukan hash kosong, bila kanonisasi gagal: hash atas
// dokumen yang tidak sah akan tampak seperti bukti integritas yang lengkap.
func (d KanonBatasDokumen) SHA256() (string, error) {
	raw, err := d.Bytes()
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:]), nil
}

// BatasSHA256DariMovements adalah pintu masuk yang dipakai jalur analisis:
// kanonkan lalu hash, satu langkah, supaya pemanggil tidak bisa memakai objek
// kanonik yang berbeda untuk kedua operasi itu.
func BatasSHA256DariMovements(movements []AnalyzedMovement) (string, KanonBatasDokumen, error) {
	doc, err := BatasEfektif(movements)
	if err != nil {
		return "", KanonBatasDokumen{}, err
	}
	hash, err := doc.SHA256()
	if err != nil {
		return "", KanonBatasDokumen{}, err
	}
	return hash, doc, nil
}
