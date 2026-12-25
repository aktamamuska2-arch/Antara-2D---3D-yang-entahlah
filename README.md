# Papan & Balok — Eksplorasi 2D ke 3D

Visualisasi spasial interaktif berbasis **Next.js 15** dan **Three.js** di mana **seluruh halaman web 2D berperan sebagai sebuah papan berengsel**.

Di mode 2D, setiap kartu hanya menampilkan jendela bersih berisi model 3D yang bisa diputar bebas tanpa bingkai atau penghalang. Begitu tombol **Perbesar** ditekan, seluruh tampilan halaman 2D tersebut langsung terlipat jatuh ke belakang berporos di tepi bawah layar—memperlihatkan model 3D menembus keluar lewat lubang jendelanya—lengkap dengan gelembung penjelasan berujung tajam yang selalu terbaca jelas dari sudut pandang 360° mana pun.

---

## Fitur Utama

- **Jendela 2D Bersih Tanpa Penghalang**: Dalam mode gulir biasa (`idle_2d`), area pratinjau kartu hanya merender model 3D murni dengan bayangan lembut agar bebas diputar horizontal dengan mouse, sentuhan, atau tombol panah.
- **Seluruh Halaman 2D Menjadi Papan Berengsel**: Modul `lib/pageSnapshot.ts` memotret seluruh tampilan DOM aktif (`header`, judul, paragraf, tombol, swatch material, kartu, dan footer) langsung ke `CanvasTexture` dalam hitungan milidetik tanpa dependensi eksternal—lengkap dengan lubang `ExtrudeGeometry` nyata tepat pada koordinat jendela kartu.
- **Fisika Pintu Terbalik & Bebas Jeda (*Zero Cooldown*)**: Gerak jatuh menggunakan persamaan pendulum pelat kaku berengsel di sisi bawah dengan pantulan lantai elastis, kepulan debu radial, serta efek suara prosedural. Tombol **Kecilkan** dapat ditekan kapan saja—bahkan di tengah jatuhan—dan halaman langsung berputar balik tegak ke mode 2D.
- **3 Model Rekayasa Prosedural Nyata**: Seluruh geometri 3D dibangun 100% secara prosedural dengan `Three.js` (tanpa file `.glb`/`.gltf` eksternal).
- **Gelembung Penjelasan 3D (*Billboard Callouts*)**: Setelah halaman rebah, 4 gelembung anotasi dengan ujung segitiga tajam (SVG) menunjuk tepat ke koordinat lokal tiap komponen struktur dan selalu menghadap lurus ke depan di layar. Dilengkapi algoritma anti-tumpang-tindih kiri/kanan.
- **4 Pilihan Material Fisik**: *Batu Kapur*, *Grafit Anodis*, *Kuningan Sikat*, dan *Keramik Kobalt* yang dapat diganti secara instan baik di mode 2D maupun mode 3D.
- **Satu Konteks WebGL Persisten**: Menggunakan teknik `setViewport` + `setScissor` pada satu `WebGLRenderer` sehingga transisi 2D ↔ 3D tidak pernah melakukan *remount* kanvas.
- **Suara Benturan Prosedural**: Sintesis Web Audio API (`lib/sound.ts`) untuk suara pelepasan engsel, benturan lantai, dan kebangkitan papan—dilengkapi tombol bisu/suara.
- **Responsif & Aksesibel**: Mendukung layar desktop hingga mobile (`390×844` tanpa *horizontal scroll*), navigasi keyboard penuh, dan penghormatan terhadap preferensi `prefers-reduced-motion`.

---

## Koleksi Model & Struktur Teranotasi

| No | Model | Dimensi (P × T × L) | Material Bawaan | 4 Struktur Kunci (Callout 3D) |
| :--- | :--- | :---: | :--- | :--- |
| **01** | **Roket Orbital**<br><sub>Peluncur antariksa tiga tingkat & sirip delta</sub> | `1,32 × 2,16 × 0,92 m` | Batu Kapur | Moncong & Muatan, Cincin Pemisah Tingkat, Sirip Stabilisator, Nozel Pendorong |
| **02** | **Mercusuar Pesisir**<br><sub>Menara pemandu laut dengan lensa Fresnel</sub> | `1,36 × 2,14 × 0,94 m` | Grafit Anodis | Kubah & Penangkal Petir, Lensa Fresnel, Balkon Pengawas, Menara & Fondasi |
| **03** | **Mesin Silinder**<br><sub>Potongan piston, katup & roda gila</sub> | `1,42 × 2,02 × 0,92 m` | Kuningan Sikat | Busi Pemantik, Kepala Silinder & Katup, Piston & Sirip Pendingin, Roda Gila (Flywheel) |

---

## Pilihan Material

| Material | Karakter Permukaan | Aksen |
| :--- | :--- | :--- |
| **Batu Kapur** | Doff hangat bertekstur butiran halus | Biru anodis |
| **Grafit Anodis** | Metalik gelap satin | Biru kobalt cerah |
| **Kuningan Sikat** | Logam kuningan hangat reflektif | Perak sikat & besi gelap |
| **Keramik Kobalt** | Keramik mengilap (`clearcoat`) biru tua | Abu baja satin |

---

## Interaksi & Pintasan Keyboard

### Mode 2D (Gulir Halaman)
| Aksi | Kontrol |
| :--- | :--- |
| Putar model 3D di dalam jendela kartu | Seret horizontal pada area jendela |
| Putar model dengan keyboard | `←` / `→` saat jendela kartu fokus |
| Perbesar & jatuhkan halaman 2D | Klik **Perbesar [Nama Model]** atau tekan `Enter` / `Space` |
| Atur ulang sudut putar model | Klik **Atur Ulang** |

### Mode 3D (Setelah Halaman Rebah)
| Aksi | Kontrol |
| :--- | :--- |
| Orbit kamera 360° | Seret di area ruang 3D |
| Zoom kamera | Gulir roda mouse (*scroll wheel*) |
| Pilih sudut kamera cepat | **Isometrik**, **Samping**, atau **Atas** |
| Sorot detail komponen | Klik gelembung anotasi mana saja |
| Tampilkan / sembunyikan anotasi | Klik **Label** atau tekan `L` |
| Jatuhkan ulang halaman | Klik **Jatuhkan Ulang** atau tekan `R` |
| Sembunyikan / tampilkan dock kontrol | Klik tombol lipat atau tekan `H` |
| Kembali ke halaman 2D | Klik **Kecilkan ke 2D** atau tekan `Esc` |

---

## Arsitektur & Cara Kerja

```text
┌───────────────────────────────────────────────────────────────────┐
│  Mode 2D (idle_2d)                                                │
│  • DOM HTML/Tailwind asli tampil tajam (z-10 / header z-30)       │
│  • SpatialCanvas (z-20) merender HANYA model 3D di area jendela   │
│    menggunakan setViewport + setScissor (transparan di luar kartu)│
└───────────────────────────────┬───────────────────────────────────┘
                                │ Klik "Perbesar" (0 ms jeda)
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│  Snapshot & Pembuatan Papan (lib/pageSnapshot.ts + geometry.ts)   │
│  • Membaca getBoundingClientRect() & style elemen DOM aktif       │
│  • Menggambar ulang halaman 2D saat ini ke CanvasTexture          │
│  • Memotong lubang ExtrudeGeometry tepat di area jendela kartu    │
│  • Memasang engsel baja di tepi bawah halaman (z = 0, y = 0)      │
└───────────────────────────────┬───────────────────────────────────┘
                                │
                                ▼
┌───────────────────────────────────────────────────────────────────┐
│  Simulasi Fisika & Kamera (lib/physics.ts + SpatialCanvas.tsx)    │
│  • Papan rebah ke belakang: θ = 0 → π/2 (rotation.x = -θ)         │
│  • Kamera bergeser mulus dari lurus depan 2D → isometrik 3D       │
│  • Model 3D menembus keluar lubang dengan oklusi Z-buffer nyata   │
│  • CalloutOverlay memproyeksikan titik 3D → gelembung SVG tajam   │
│    tanpa memicu React setState di loop 60fps                      │
└───────────────────────────────┬───────────────────────────────────┘
                                │ Klik "Kecilkan" / Esc (kapan saja)
                                ▼
                 Papan bangkit ke θ = 0 → kembali ke DOM 2D
```

### Model Matematika Utama (`lib/physics.ts`)

- **Percepatan sudut pintu berengsel bawah**:
  ```text
  α = (3 · g / (2 · H)) · sin(θ)
  ```
  Diredam oleh hambatan udara eksponensial dan memantul elastis saat menyentuh lantai (`θ = π/2`).
- **Jaminan bebas tabrakan busur (*Arc Clearance*)**:
  `computeViewportBoardLayout()` memetakan rasio layar ke dimensi papan dunia (`VIEWPORT_BOARD_H = 6.0 m`), menempatkan model 3D tepat di `z = -holeCenterY` (agar saat rebah 90° lubang mendarat tepat di tengah model), lalu mencari skala model terbesar yang memenuhi syarat geometri busur:
  ```text
  √(rFar² − blockFarZ²) > blockHeight + margin
  ```
- **Pembalikan tanpa jeda**: `triggerDoorRise()` dapat dipanggil dari sudut `θ` mana pun (termasuk saat masih jatuh) menggunakan pegas teredam kritis (*critically damped spring*) menuju `θ = 0`.

---

## Struktur Proyek

```text
├── app/
│   ├── globals.css              # Konfigurasi Tailwind v4 & token font
│   ├── layout.tsx               # Root layout, metadata, dan Google Fonts
│   └── page.tsx                 # Halaman utama (merender SpatialExperience)
├── components/
│   ├── CalloutOverlay.tsx       # Gelembung penjelasan 3D + ekor segitiga SVG tajam
│   ├── ExpandedDock.tsx         # Bar status atas & dock kontrol mode 3D
│   ├── SpatialCanvas.tsx        # Renderer WebGL tunggal, scissoring, fisika & proyeksi callout
│   ├── SpatialExperience.tsx    # Koordinator utama halaman 2D/3D, tabel spesifikasi & navigasi
│   └── SpecimenSection.tsx      # Kartu editorial tiap spesimen dengan jendela 3D kosong
├── hooks/
│   └── use-mobile.ts            # Utility breakpoint (bawaan template)
├── lib/
│   ├── geometry.ts              # Builder prosedural Roket, Mercusuar, Mesin & papan layar penuh
│   ├── pageSnapshot.ts          # Snapshot DOM halaman 2D ke CanvasTexture berkecepatan tinggi
│   ├── physics.ts               # Fisika pendulum pintu terbalik & kalkulasi celah busur
│   ├── physics.test.ts          # Unit test deterministik (node:test)
│   ├── sound.ts                 # Synthesizer efek suara Web Audio API
│   ├── specimens.ts             # Data 3 model, 4 finish material & koordinat callout
│   ├── textures.ts              # Tekstur prosedural (grain batu/logam, lantai datum, bayangan)
│   └── utils.ts                 # Helper className
├── metadata.json                # Identitas aplikasi
├── next.config.ts               # Konfigurasi Next.js
├── package.json                 # Daftar skrip & dependensi
└── tsconfig.json                # Konfigurasi TypeScript
```

---

## Teknologi

- **Framework**: Next.js `15.4.9` (App Router) & React `19.2.1`
- **Bahasa**: TypeScript `5.9.3`
- **Grafis 3D**: Three.js `0.188.0` (`RoomEnvironment`, `PMREMGenerator`, `ExtrudeGeometry`, `LatheGeometry`, `InstancedMesh`)
- **Styling**: Tailwind CSS `4.1.11` (`@tailwindcss/postcss`)
- **Ikon & Tipografi**: `lucide-react` `0.553.0`, Plus Jakarta Sans, DM Sans, IBM Plex Mono
- **Audio**: Web Audio API prosedural (tanpa file audio eksternal)
- **Pengujian Logika**: `node:test` + `tsx`

---

## Menjalankan Secara Lokal

Pastikan **Node.js 20+** sudah terpasang.

```bash
# 1. Pasang dependensi
npm install

# 2. Jalankan server pengembangan (port 3000)
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) di peramban. Aplikasi ini berjalan sepenuhnya di sisi klien dan **tidak memerlukan API key maupun database** untuk semua fitur visualisasi 2D/3D.

### Skrip Lainnya

```bash
# Build produksi
npm run build

# Jalankan hasil build produksi
npm run start

# Jalankan unit test fisika & geometri celah busur (6 pengujian)
npx --yes tsx --test lib/physics.test.ts

# Pemeriksaan lint kode
npm run lint
```

> **Catatan Lint**: File starter bawaan `hooks/use-mobile.ts` (tidak dipakai oleh komponen aplikasi utama) saat ini menghasilkan 1 error `react-hooks/set-state-in-effect` pada konfigurasi ESLint Next.js terbaru. Seluruh file di `app/`, `components/`, dan `lib/` bebas dari error dan warning.

---

## Catatan Performa

- **Rendering Sesuai Kebutuhan (*On-Demand*)**: Saat tidak ada animasi atau interaksi, loop `requestAnimationFrame` berhenti otomatis untuk menghemat CPU/GPU.
- **Pembaruan Anotasi Imperatif**: Posisi keempat gelembung penjelasan dan ujung panah SVG diperbarui langsung via DOM `ref` (`translate3d` + `points`), sehingga bebas *re-render* React di 60fps.
- **Deteksi Software WebGL**: Saat berjalan di lingkungan tanpa GPU (*SwiftShader/llvmpipe*), renderer otomatis membatasi DPR ke `1` dan menyinkronkan frame lewat `gl.fenceSync` tanpa mengubah isi adegan ataupun fisika simulasi.
- **Tanpa `backdrop-filter` di atas WebGL**: Seluruh HUD dan gelembung anotasi menggunakan permukaan solid `bg-white` / `bg-white/95` agar komposisi WebGL tetap cepat dan tajam.
