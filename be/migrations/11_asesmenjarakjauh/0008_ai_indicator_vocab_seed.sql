-- T17: daftar tertutup kosakata indikator AI (Alumada).
--
-- 21 indikator ini diambil dari `implementation/03-rubric/rubrics/seri1..4.json`
-- di repo Alumada (kunci `id` pada setiap indikator). Disimpan di LSP supaya
-- perbedaan kosakata bisa DIUKUR: berapa indikator dikirim engine, berapa yang
-- dikenali LSP, dan apakah ada yang bertambah tanpa diketahui.
--
-- Tabel ini BUKAN pemetaan. Tidak ada kolom yang menghubungkan baris di sini
-- ke `remote_assessment_rubrics.indicators`. Kolom `kelompok` hanya menyebut
-- satuan/keluarga pengukuran menurut engine, bukan kriteria rubrik LSP.
--
-- Kolom `satuan` diisi apa adanya dari rubrik Alumada. Beberapa nilai terlihat
-- janggal ("torso" sebagai satuan jarak, "rasio" sebagai satuan perubahan
-- orientasi); nilai itu DIPERTAHANKAN karena menggambarkan apa yang benar-benar
-- ditulis engine, bukan apa yang seharusnya. Membetulkannya di sini akan
-- membuat perbandingan berikutnya membandingkan tebakan LSP dengan engine.
INSERT INTO remote_assessment_ai_indicator_vocab (indicator_id, nama, satuan, kelompok) VALUES
    ('jarak_kedua_tangan',          'Jarak kedua tangan',          'torso',   'pose'),
    ('kecepatan_puncak_tangan',     'Kecepatan puncak tangan',     'torso',   'kinematik'),
    ('kedalaman_kuda_kuda',         'Kedalaman kuda-kuda',         'torso',   'pose'),
    ('kelancaran_segmen',           'Kelancaran segmen',           'rasio',   'temporal'),
    ('kembali_ke_posisi_awal',      'Kembali ke posisi awal',      'torso',   'pose'),
    ('keseimbangan_pasca_mendarat', 'Keseimbangan pasca mendarat', 'torso',   'pose'),
    ('koordinasi_tangan_kaki',      'Koordinasi tangan-kaki',      'detik',   'temporal'),
    ('orientasi_tongkat',           'Orientasi tongkat',           'derajat', 'pose'),
    ('perpindahan_kaki',            'Perpindahan kaki',            'torso',   'pose'),
    ('perubahan_orientasi',         'Perubahan orientasi',         'rasio',   'temporal'),
    ('postur_torso_tegak',          'Postur torso tegak',          'derajat', 'pose'),
    ('rotasi_torso',                'Rotasi torso',                'rasio',   'pose'),
    ('sinkronisasi_tangan_kaki',    'Sinkronisasi tangan-kaki',    'detik',   'temporal'),
    ('stabilitas_jarak_tangan',     'Stabilitas jarak tangan',     'torso',   'temporal'),
    ('stabilitas_pergelangan_kaki', 'Stabilitas pergelangan kaki', 'torso',   'temporal'),
    ('stabilitas_pinggul',          'Stabilitas pinggul',          'torso',   'temporal'),
    ('sudut_lutut_depan',           'Sudut lutut depan',           'derajat', 'pose'),
    ('sudut_siku_dua_lengan',       'Sudut siku dua lengan',       'derajat', 'pose'),
    ('sudut_siku_pukulan',          'Sudut siku pukulan',          'derajat', 'pose'),
    ('sudut_siku_tangan_tangkis',   'Sudut siku tangan tangkis',   'derajat', 'pose'),
    ('tinggi_loncatan',             'Tinggi loncatan',             'torso',   'kinematik')
ON CONFLICT (indicator_id) DO NOTHING;
