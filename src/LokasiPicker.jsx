// src/LokasiPicker.jsx
// Pilih lokasi temu: cari tempat nyata (Photon/OpenStreetMap), gunakan lokasi perangkat,
// dengan pratinjau Google Maps kecil. Memanggil onChange({ label, coords }) atau onChange(null).
import React, { useEffect, useState } from 'react';

const KOORDINAT_DEFAULT_SURABAYA = { latitude: -7.2575, longitude: 112.7521 };

const formatAlamat = (properties = {}) =>
  [...new Set([properties.street, properties.district, properties.city, properties.state].filter(Boolean))].join(', ');

export default function LokasiPicker({ onChange, mapHeight = 'h-40' }) {
  const [input, setInput] = useState('');
  const [terpilih, setTerpilih] = useState('');
  const [koordinat, setKoordinat] = useState(null);
  const [mencariPerangkat, setMencariPerangkat] = useState(false);
  const [pesan, setPesan] = useState('');
  const [rekomendasi, setRekomendasi] = useState([]);
  const [mencariRekomendasi, setMencariRekomendasi] = useState(false);
  const [errorRekomendasi, setErrorRekomendasi] = useState('');
  const [pencarianAktif, setPencarianAktif] = useState(false);

  const pilih = (label, coords, info) => {
    setInput(label);
    setTerpilih(label);
    setKoordinat(coords);
    setPesan(info);
    setPencarianAktif(false);
    setRekomendasi([]);
    setErrorRekomendasi('');
    onChange({ label, coords });
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    setKoordinat(null);
    setTerpilih('');
    setPesan('');
    setPencarianAktif(true);
    onChange(null);
  };

  const handlePilihRekomendasi = (r) => {
    const [longitude, latitude] = r.geometry.coordinates;
    const nama = r.properties.name || r.properties.street || 'Lokasi pilihan';
    const alamat = formatAlamat(r.properties);
    pilih(alamat ? `${nama}, ${alamat}` : nama, { latitude, longitude }, 'Lokasi dipilih. Peta sudah diarahkan ke titik tersebut.');
  };

  const handleGunakanLokasiSaatIni = () => {
    if (!navigator.geolocation) {
      setPesan('Browser ini tidak mendukung pendeteksian lokasi. Silakan cari lokasi secara manual.');
      return;
    }
    setMencariPerangkat(true);
    setPesan('Mengambil lokasi perangkat...');
    setPencarianAktif(false);
    setRekomendasi([]);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const teks = `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
        pilih(`Lokasi saat ini (${teks})`, { latitude: coords.latitude, longitude: coords.longitude },
          'Lokasi ditemukan. Peta sudah diarahkan ke posisi kamu.');
        setMencariPerangkat(false);
      },
      (error) => {
        const pesanError = {
          1: 'Izin lokasi ditolak. Aktifkan izin lokasi di browser, lalu coba lagi.',
          2: 'Lokasi tidak dapat ditemukan. Pastikan GPS atau layanan lokasi perangkat aktif.',
          3: 'Pencarian lokasi terlalu lama. Silakan coba lagi.',
        };
        setPesan(pesanError[error.code] || 'Terjadi kesalahan saat mengambil lokasi. Silakan coba lagi.');
        setMencariPerangkat(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  // Rekomendasi tempat saat mengetik (debounce 450 ms)
  useEffect(() => {
    const kataKunci = input.trim();
    if (!pencarianAktif || kataKunci.length < 3) {
      setRekomendasi([]);
      setMencariRekomendasi(false);
      setErrorRekomendasi('');
      return undefined;
    }
    const controller = new AbortController();
    const fokus = koordinat || KOORDINAT_DEFAULT_SURABAYA;
    setMencariRekomendasi(true);
    setErrorRekomendasi('');
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: kataKunci, lat: String(fokus.latitude), lon: String(fokus.longitude), limit: '6', countrycode: 'ID',
        });
        const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Pencarian lokasi gagal');
        const data = await response.json();
        setRekomendasi(Array.isArray(data.features) ? data.features : []);
      } catch (error) {
        if (error.name !== 'AbortError') {
          setRekomendasi([]);
          setErrorRekomendasi('Rekomendasi tempat belum dapat dimuat. Silakan coba lagi.');
        }
      } finally {
        if (!controller.signal.aborted) setMencariRekomendasi(false);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input, pencarianAktif, koordinat]);

  const queryPeta = koordinat ? `${koordinat.latitude},${koordinat.longitude}` : input || 'Surabaya';
  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(queryPeta)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;
  const dropdownOpen = pencarianAktif && input.trim().length >= 3;

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            placeholder="Cari tempat, contoh: Taman Bungkul"
            value={input}
            onChange={handleInputChange}
            onFocus={() => { if (input.trim().length >= 3 && !terpilih) setPencarianAktif(true); }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
            autoComplete="off"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={dropdownOpen}
            aria-controls="lokasi-picker-listbox"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs font-normal focus:outline-none focus:border-[#2F7D5B]"
          />
          {dropdownOpen && (
            <div id="lokasi-picker-listbox" role="listbox"
              className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
              {mencariRekomendasi && (
                <div className="px-3 py-2.5 text-xs text-gray-500 flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-gray-300 border-t-[#2F7D5B] rounded-full animate-spin" />
                  Mencari tempat...
                </div>
              )}
              {!mencariRekomendasi && errorRekomendasi && (
                <div className="px-3 py-2.5 text-xs text-amber-700">{errorRekomendasi}</div>
              )}
              {!mencariRekomendasi && !errorRekomendasi && rekomendasi.length === 0 && (
                <div className="px-3 py-2.5 text-xs text-gray-500">Tempat tidak ditemukan. Coba kata kunci lain.</div>
              )}
              {!mencariRekomendasi && rekomendasi.map((r) => {
                const alamat = formatAlamat(r.properties);
                const nama = r.properties.name || r.properties.street || 'Lokasi tanpa nama';
                return (
                  <button key={`${r.properties.osm_type}-${r.properties.osm_id}`} type="button" role="option" aria-selected="false"
                    onClick={() => handlePilihRekomendasi(r)}
                    className="w-full px-3 py-2.5 flex items-start gap-2.5 text-left border-b border-gray-100 last:border-b-0 hover:bg-[#F3F8F5] transition-colors">
                    <svg className="w-4 h-4 mt-0.5 text-[#2F7D5B] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 21s6-5.33 6-11a6 6 0 10-12 0c0 5.67 6 11 6 11z" />
                      <circle cx="12" cy="10" r="2" strokeWidth="2" />
                    </svg>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-gray-800 truncate">{nama}</span>
                      {alamat && <span className="block text-[11px] text-gray-500 mt-0.5 truncate">{alamat}</span>}
                    </span>
                  </button>
                );
              })}
              {!mencariRekomendasi && rekomendasi.length > 0 && (
                <div className="px-3 py-1.5 bg-gray-50 text-[10px] text-gray-400 text-right">Data lokasi © OpenStreetMap contributors</div>
              )}
            </div>
          )}
        </div>
        <button type="button" onClick={handleGunakanLokasiSaatIni} disabled={mencariPerangkat}
          className="px-3 py-2 bg-[#EAF5EF] text-[#2F7D5B] border border-[#2F7D5B] rounded-lg font-bold text-[11px] hover:bg-[#2F7D5B] hover:text-white transition-colors disabled:opacity-60 disabled:cursor-wait whitespace-nowrap">
          {mencariPerangkat ? 'Mencari lokasi...' : 'Gunakan lokasi saat ini'}
        </button>
      </div>

      {pesan && (
        <p className={`text-[11px] mt-1.5 ${koordinat ? 'text-green-700' : 'text-amber-700'}`} role="status">{pesan}</p>
      )}
      {terpilih && (
        <p className="mt-1.5 text-[11px] font-semibold text-green-800">Lokasi terpilih: {terpilih}</p>
      )}

      <div className={`w-full ${mapHeight} mt-2 rounded-lg overflow-hidden border border-gray-200 bg-gray-100`}>
        <iframe title="Pratinjau peta lokasi temu" width="100%" height="100%" frameBorder="0" style={{ border: 0 }} src={mapUrl} loading="lazy" />
      </div>
    </div>
  );
}
