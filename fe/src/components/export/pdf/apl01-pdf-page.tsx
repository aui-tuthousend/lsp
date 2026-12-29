// Halaman 2 dokumen export Pra-Asesmen: "Formulir Permohonan Sertifikasi
// Kompetensi Kerja". Tata letak mengikuti template resmi (presisi referensi):
//  - Judul 2 baris (tengah, tebal, kapital).
//  - Bagian 1: Rincian Data Peserta (a. Data Pribadi, b. Pendidikan Formal,
//    c. Pekerjaan) + strip "Nama yang akan diikutsertakan".
//  - Bagian 2: Data Sertifikasi (Skema, Nomor, Tujuan Asesmen).
//
// Menggantikan blok APL-01 lama (yang mengalir). Hanya di-load dinamis di sisi
// klien (lihat export-*-dialog).

import { Text, View } from '@react-pdf/renderer'
import type { AssessmentPurpose } from '@/routes/asesi/permohonan/-types'
import type { Apl01FormData } from '../models/-apl01'
import { FormRow, FormTable, INK, PdfCheckbox, pdfStyles } from './pdf-primitives'

/** Prefiks bidang pada judul (sesuai template resmi). */
const FORM_BIDANG = 'BIDANG SATUAN PENGAMANAN'

/** Nomor rumah belum tersedia di master profil — diisi placeholder. */
const EMPTY_PHONE = '—'

/** Pilihan tujuan asesmen (urutan mengikuti template: baris atas lalu bawah). */
const PURPOSE_ROWS: { key: string; label: string }[][] = [
  [
    { key: 'SERTIFIKASI', label: 'Sertifikasi' },
    { key: 'REKOGNISI_PEMBELAJARAN_LAMPAU', label: 'Rekognisi Pembelajaran Lampau' },
  ],
  [
    { key: 'SERTIFIKASI_ULANG', label: 'Sertifikasi Ulang' },
    { key: 'PENGAKUAN_KOMPETENSI_TERKINI', label: 'Pengakuan Kompetensi Terkini (PKT)' },
  ],
]

/** Jumlah kotak strip nama peserta. */
const NAME_BOX_COUNT = 20

/** Baris "Tujuan Asesmen": 2 baris × 2 kotak centang (tercentang sesuai data). */
function PurposeCell({ purposeKey }: { purposeKey?: AssessmentPurpose }) {
  return (
    <View>
      {PURPOSE_ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={{ flexDirection: 'row', marginTop: rowIndex === 0 ? 0 : 2 }}>
          {row.map((option, optionIndex) => (
            <View
              key={option.key}
              style={{ flexDirection: 'row', alignItems: 'center', width: optionIndex === 0 ? '52%' : undefined }}
            >
              <PdfCheckbox checked={purposeKey === option.key} />
              <Text style={{ marginLeft: 3 }}>{option.label}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  )
}

/** Halaman 2: Formulir Permohonan Sertifikasi Kompetensi Kerja. */
export function Apl01PdfSection({ data }: { data: Apl01FormData }) {
  const pribadi = data.asesi
  const edu = data.formalEducation
  const occ = data.occupationDetail

  return (
    <View>
      <View style={pdfStyles.docHeader}>
        <Text style={pdfStyles.docTitle}>FORMULIR PERMOHONAN SERTIFIKASI KOMPETENSI KERJA</Text>
        <Text style={pdfStyles.docSubtitle}>
          {FORM_BIDANG} - {data.schemaName.toUpperCase()}
        </Text>
      </View>

      <Text style={pdfStyles.bagianTitle}>Bagian 1 : Rincian Data Peserta</Text>
      <Text style={pdfStyles.intro}>
        Pada bagian ini, cantumkan data pribadi, pendidikan formal, dan data pekerjaan Anda pada saat ini.
      </Text>

      <Text style={pdfStyles.subTitle}>a. Data Pribadi</Text>
      <FormTable>
        <FormRow label="Nomor KTP/SIM">
          <Text>{pribadi.nik}</Text>
        </FormRow>
        <FormRow label="Nama Lengkap">
          <Text>{pribadi.fullName}</Text>
        </FormRow>
        <FormRow label="Tempat, Tanggal lahir">
          <Text>{pribadi.birth}</Text>
        </FormRow>
        <FormRow label="Jenis Kelamin">
          <Text>Laki-laki / Wanita *</Text>
        </FormRow>
        <FormRow label="Kebangsaan">
          <Text>{pribadi.nationality}</Text>
        </FormRow>
        <FormRow label="Alamat Rumah">
          <View style={{ flexDirection: 'row' }}>
            <Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>{pribadi.address}</Text>
            <Text>Kode pos: {data.postalCode}</Text>
          </View>
        </FormRow>
        <FormRow label="Nomor Telepon/HP">
          <View style={{ flexDirection: 'row' }}>
            <Text style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}>Rumah: {EMPTY_PHONE}</Text>
            <Text>HP: {pribadi.phone}</Text>
          </View>
        </FormRow>
        <FormRow label="Alamat Email" last>
          <Text>{data.email}</Text>
        </FormRow>
      </FormTable>

      <Text style={pdfStyles.subTitle}>b. Data Pendidikan Formal (diisi dengan pendidikan formal terakhir)</Text>
      <FormTable>
        <FormRow label="Nama Institusi">
          <Text>{edu.institution}</Text>
        </FormRow>
        <FormRow label="Jurusan/program">
          <Text>{edu.major}</Text>
        </FormRow>
        <FormRow label="Strata">
          <Text>{edu.strata}</Text>
        </FormRow>
        <FormRow label="Tahun lulus:" last>
          <Text>{edu.year}</Text>
        </FormRow>
      </FormTable>

      <Text style={pdfStyles.subTitle}>c. Data Pekerjaan (diisi dengan tempat bekerja saat ini)</Text>
      <FormTable>
        <FormRow label="Nama Perusahaan">
          <Text>{occ.company}</Text>
        </FormRow>
        <FormRow label="Jabatan">
          <Text>{occ.position}</Text>
        </FormRow>
        <FormRow label="Alamat">
          <Text>{occ.address}</Text>
        </FormRow>
        <FormRow label="No Telp/fax" last>
          <Text>{occ.phone}</Text>
        </FormRow>
      </FormTable>

      <Text style={pdfStyles.subTitle}>
        Nama yang akan diikutsertakan pada sertifikasi (diisi dengan huruf kapital/besar):
      </Text>
      <View style={{ flexDirection: 'row', marginTop: 2 }}>
        {Array.from({ length: NAME_BOX_COUNT }).map((_, index) => (
          <View
            key={index}
            style={{
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: 0,
              height: 16,
              borderTopWidth: 0.75,
              borderBottomWidth: 0.75,
              borderLeftWidth: 0.75,
              borderRightWidth: index === NAME_BOX_COUNT - 1 ? 0.75 : 0,
              borderColor: INK,
            }}
          />
        ))}
      </View>

      <Text style={pdfStyles.bagianTitle}>Bagian 2 : Data Sertifikasi</Text>
      <Text style={pdfStyles.intro}>
        Tuliskan Judul dan Nomor Skema Sertifikasi serta Daftar Unit Kompetensi sesuai kode skema sertifikasi yang anda
        ajukan untuk mendapatkan pengakuan sesuai dengan latar belakang pendidikan, pelatihan serta pengalaman kerja
        yang anda miliki.
      </Text>

      <FormTable>
        <FormRow label="Skema Sertifikasi">
          <Text>{data.schemaName}</Text>
        </FormRow>
        <FormRow label="Nomor">
          <Text>{data.schemaCode}</Text>
        </FormRow>
        <FormRow label="Tujuan Asesmen" last>
          <PurposeCell purposeKey={data.purposeKey} />
        </FormRow>
      </FormTable>
    </View>
  )
}
