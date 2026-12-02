import React, { useEffect, useState } from "react";
import { getCurrentSession } from "./utils/auth";
import { getSellerOf } from "./utils/chat";
import { transactions } from "./utils/adminStore";
import { isOfferCheckoutable, markOfferCheckedOut } from "./utils/negotiation";

const KOORDINAT_DEFAULT_SURABAYA = { latitude: -7.2575, longitude: 112.7521 };

const METODE_PEMBAYARAN_DELIVERY = [
  { value: "Transfer Bank BCA", label: "Transfer Bank BCA" },
  { value: "Transfer Bank Mandiri", label: "Transfer Bank Mandiri" },
  { value: "Transfer Bank BRI", label: "Transfer Bank BRI" },
  { value: "QRIS", label: "QRIS (Gopay / OVO / ShopeePay)" },
];

const formatAlamatRekomendasi = (properties = {}) => {
  const bagianAlamat = [properties.street, properties.district, properties.city, properties.state].filter(Boolean);
  return [...new Set(bagianAlamat)].join(", ");
};

const labelRekomendasi = (rekomendasi) => {
  const nama = rekomendasi.properties.name || rekomendasi.properties.street || "Lokasi pilihan";
  const alamat = formatAlamatRekomendasi(rekomendasi.properties);
  return alamat ? `${nama}, ${alamat}` : nama;
};

// Format "YYYY-MM-DDTHH:mm" waktu lokal, untuk atribut min pada input datetime-local
const waktuLokalSekarang = () => {
  const now = new Date();
  now.setSeconds(0, 0);
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 16);
};

export default function HalamanCheckout({ product, onBack, onNavigate, onLogout, currentUser }) {
  const item = product || {
    title: "Sepeda Kota Vintage",
    category: "Jual",
    priceText: "Rp750.000",
    image: "/images/vintage-bike.jpg",
    location: "Wonokromo",
  };

  const [deliveryMethod, setDeliveryMethod] = useState("COD"); // "COD" | "Delivery"
  const [meetingTime, setMeetingTime] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [isProcessing, setIsProcessing] = useState(false);
  const [formError, setFormError] = useState("");

  // State lokasi titik temu / alamat pengiriman
  const [inputLokasi, setInputLokasi] = useState("");
  const [lokasiTerpilih, setLokasiTerpilih] = useState("");
  const [koordinatLokasi, setKoordinatLokasi] = useState(null);
  const [pesanLokasi, setPesanLokasi] = useState("");
  const [sedangMencariLokasi, setSedangMencariLokasi] = useState(false);
  const [pencarianAktif, setPencarianAktif] = useState(false);
  const [rekomendasiLokasi, setRekomendasiLokasi] = useState([]);
  const [sedangMencariRekomendasi, setSedangMencariRekomendasi] = useState(false);
  const [errorRekomendasi, setErrorRekomendasi] = useState("");

  const isCOD = deliveryMethod === "COD";

  const handleChangeDeliveryMethod = (method) => {
    setDeliveryMethod(method);
    // COD → pembayaran dikunci ke COD; Delivery → kembali ke pilihan transfer/QRIS
    setPaymentMethod(method === "COD" ? "COD" : METODE_PEMBAYARAN_DELIVERY[0].value);
    setFormError("");
  };

  // -- Pencarian rekomendasi lokasi (Photon / OpenStreetMap) --
  useEffect(() => {
    const kataKunci = inputLokasi.trim();
    if (!pencarianAktif || kataKunci.length < 3) {
      setRekomendasiLokasi([]);
      setSedangMencariRekomendasi(false);
      setErrorRekomendasi("");
      return undefined;
    }

    const controller = new AbortController();
    const titikFokus = koordinatLokasi || KOORDINAT_DEFAULT_SURABAYA;
    setSedangMencariRekomendasi(true);
    setErrorRekomendasi("");

    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: kataKunci,
          lat: String(titikFokus.latitude),
          lon: String(titikFokus.longitude),
          limit: "6",
          countrycode: "ID",
        });
        const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Pencarian lokasi gagal");
        const data = await response.json();
        setRekomendasiLokasi(Array.isArray(data.features) ? data.features : []);
      } catch (error) {
        if (error.name !== "AbortError") {
          setRekomendasiLokasi([]);
          setErrorRekomendasi("Rekomendasi tempat belum dapat dimuat. Silakan coba lagi.");
        }
      } finally {
        if (!controller.signal.aborted) setSedangMencariRekomendasi(false);
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inputLokasi, pencarianAktif, koordinatLokasi]);

  const handleInputLokasiChange = (e) => {
    setInputLokasi(e.target.value);
    setKoordinatLokasi(null);
    setLokasiTerpilih("");
    setPesanLokasi("");
    setPencarianAktif(true);
  };

  const handlePilihRekomendasi = (rekomendasi) => {
    const [longitude, latitude] = rekomendasi.geometry.coordinates;
    const label = labelRekomendasi(rekomendasi);
    setInputLokasi(label);
    setKoordinatLokasi({ latitude, longitude });
    setLokasiTerpilih(label);
    setPesanLokasi("Lokasi dipilih. Peta sudah diarahkan ke titik tersebut.");
    setPencarianAktif(false);
    setRekomendasiLokasi([]);
    setErrorRekomendasi("");
    setFormError("");
  };

  // Enter: pilih rekomendasi teratas bila ada, kalau tidak pakai teks yang diketik
  const handleKonfirmasiLokasi = () => {
    const kataKunci = inputLokasi.trim();
    if (!kataKunci) {
      setPesanLokasi("Ketik nama lokasi terlebih dahulu.");
      return;
    }
    if (rekomendasiLokasi.length > 0) {
      handlePilihRekomendasi(rekomendasiLokasi[0]);
      return;
    }
    setKoordinatLokasi(null);
    setLokasiTerpilih(kataKunci);
    setPesanLokasi("Lokasi dipilih.");
    setPencarianAktif(false);
    setRekomendasiLokasi([]);
    setFormError("");
  };

  const handleGunakanLokasiSaatIni = () => {
    if (!navigator.geolocation) {
      setPesanLokasi("Browser ini tidak mendukung pendeteksian lokasi. Silakan cari lokasi secara manual.");
      return;
    }
    setSedangMencariLokasi(true);
    setPesanLokasi("Mengambil lokasi perangkat...");
    setPencarianAktif(false);
    setRekomendasiLokasi([]);

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const koordinatTeks = `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
        setKoordinatLokasi({ latitude: coords.latitude, longitude: coords.longitude });
        setInputLokasi("Lokasi saya saat ini");
        setLokasiTerpilih(`Lokasi saat ini (${koordinatTeks})`);
        setPesanLokasi("Lokasi ditemukan. Peta sudah diarahkan ke posisi kamu.");
        setSedangMencariLokasi(false);
        setFormError("");
      },
      (error) => {
        const pesanError = {
          1: "Izin lokasi ditolak. Aktifkan izin lokasi di browser, lalu coba lagi.",
          2: "Lokasi tidak dapat ditemukan. Pastikan GPS atau layanan lokasi perangkat aktif.",
          3: "Pencarian lokasi terlalu lama. Silakan coba lagi.",
        };
        setPesanLokasi(pesanError[error.code] || "Terjadi kesalahan saat mengambil lokasi. Silakan coba lagi.");
        setSedangMencariLokasi(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const queryPeta = koordinatLokasi
    ? `${koordinatLokasi.latitude},${koordinatLokasi.longitude}`
    : lokasiTerpilih || `${item.location || "Wonokromo"}, Surabaya`;
  const mapUrl = `https://maps.google.com/maps?q=${encodeURIComponent(queryPeta)}&t=&z=16&ie=UTF8&iwloc=&output=embed`;

  // Compute pricing (pakai harga barang / harga deal, bukan angka tetap)
  const rawPrice =
    Number(item.dealPrice || item.price) ||
    Number(String(item.priceText || "").replace(/\D/g, "")) ||
    0;
  const serviceFee = 5000;
  const totalPrice = rawPrice + serviceFee;
  const isDealPrice = Boolean(item.dealPrice);
  const formatRp = (value) => `Rp${Number(value || 0).toLocaleString("id-ID")}`;

  const handlePayNow = (e) => {
    e.preventDefault();

    if (!meetingTime) {
      setFormError("Pilih tanggal & waktu pertemuan terlebih dahulu.");
      return;
    }
    // Bandingkan per menit (input datetime-local tidak punya detik),
    // supaya menit yang sedang berjalan tetap dianggap valid.
    const awalMenitIni = new Date();
    awalMenitIni.setSeconds(0, 0);
    if (new Date(meetingTime) < awalMenitIni) {
      setFormError("Tanggal & waktu pertemuan tidak boleh di masa lalu.");
      return;
    }
    if (!lokasiTerpilih) {
      setFormError(isCOD ? "Tentukan titik temu terlebih dahulu." : "Tentukan alamat pengiriman terlebih dahulu.");
      return;
    }

    // Deal hasil negosiasi hanya boleh di-checkout sekali
    if (item.offerId && !isOfferCheckoutable(item.offerId)) {
      setFormError("Kesepakatan ini sudah di-checkout sebelumnya. Cek Riwayat Transaksi di Profil.");
      return;
    }

    // Pakai user milik tab ini, bukan sesi lain yang mungkin login di tab sebelah
    const buyer = currentUser || getCurrentSession();
    if (buyer?.username && buyer.username === getSellerOf(item).id) {
      setFormError("Anda tidak bisa membeli barang milik sendiri.");
      return;
    }

    setFormError("");
    setIsProcessing(true);

    // Catat transaksi agar muncul di Panel Admin → Transaksi
    const record = transactions.add({
      itemId: item.id ?? null,
      itemTitle: item.title,
      itemImage: item.image || item.images?.[0] || "",
      category: item.category,
      buyerId: buyer?.username || "tamu",
      buyerName: buyer?.fullName || buyer?.username || "Tamu",
      sellerName: item.seller || getSellerOf(item).name,
      amount: rawPrice,
      serviceFee,
      total: totalPrice,
      paymentMethod,
      deliveryMethod,
      meetingTime: meetingTime || null,
      meetingLocation: lokasiTerpilih,
      meetingCoordinates: koordinatLokasi,
      notes: notes.trim(),
      // COD belum dibayar sampai barang diserahkan di titik temu
      status: deliveryMethod === "COD" ? "Menunggu COD" : "Dibayar",
      source: item.isInstantAuctionBuy ? "Beli langsung lelang" : item.dealPrice ? "Harga hasil negosiasi" : "Checkout",
      offerId: item.offerId ?? null,
    });

    if (item.offerId) markOfferCheckedOut(item.offerId, record.id);

    setTimeout(() => {
      setIsProcessing(false);
      if (onNavigate) {
        onNavigate("payment_success", {
          product: {
            ...item,
            deliveryMethod,
            totalPaid: totalPrice,
            transactionId: record.id,
          },
        });
      }
    }, 800);
  };

  return (
    <div className="min-h-screen bg-[#FBFDFB] font-plusJakartaSans text-[#1F2A24] flex flex-col justify-between">
      {/* ================= NAVBAR ================= */}
      <header className="w-full border-b border-[#EAEFEA] bg-white sticky top-0 z-40">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 h-[72px] flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2.5 text-left group focus:outline-none"
            aria-label="Kembali ke beranda"
          >
            <div className="flex items-center justify-center rounded-[11px] bg-[#2F7D5B] shadow-[0_6px_16px_rgba(47,125,91,0.22)] w-[35px] h-[35px] transition-transform group-hover:scale-105">
              <span className="text-[#FFF] text-[19px] font-extrabold leading-none tracking-[-0.0368em]">
                T
              </span>
            </div>
            <span className="text-[#1F2A24] text-[21px] font-extrabold tracking-[-0.0333em]">
              TradeMe
            </span>
          </button>

          <button
            type="button"
            onClick={onBack}
            className="p-2 text-[#1F2A24] hover:bg-gray-100 rounded-lg transition-colors focus:outline-none"
            aria-label="Menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </header>

      {/* ================= MAIN CONTAINER ================= */}
      <main className="max-w-[760px] mx-auto px-4 sm:px-6 py-8 sm:py-10 w-full flex-1">
        {/* Breadcrumb / Eyebrow */}
        <p className="text-[#2F7D5B] text-[11px] font-extrabold leading-[16.5px] tracking-[0.1636em] uppercase mb-2">
          Langkah Terakhir
        </p>

        {/* Heading */}
        <h1 className="text-3xl sm:text-[36px] font-bold text-[#1F2A24] leading-tight tracking-[-0.025em] mb-7">
          Pembayaran & serah terima
        </h1>

        {/* 1. Item Summary Card */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex items-center justify-between gap-4 mb-6 shadow-xs">
          <div className="flex items-center gap-3.5">
            <img
              src={item.image || "/images/vintage-bike.jpg"}
              alt={item.title}
              className="w-16 h-16 sm:w-18 sm:h-18 rounded-xl object-cover shrink-0 border border-gray-100"
            />
            <div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EAF5EF] text-[#2F7D5B] inline-block mb-1">
                {item.category || "Jual"}
              </span>
              <h2 className="text-sm sm:text-base font-bold text-[#1F2A24] line-clamp-1">
                {item.title}
              </h2>
              <p className="text-xs text-[#718096] mt-0.5">
                Dijual oleh {item.seller || getSellerOf(item).name}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="text-base sm:text-lg font-bold text-[#1F2A24] block">
              {formatRp(rawPrice)}
            </span>
            {isDealPrice && (
              <span className="text-[10px] font-semibold text-[#2F7D5B] block">Harga hasil negosiasi</span>
            )}
          </div>
        </div>

        {/* 2. Metode Serah Terima Card */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 mb-6 shadow-xs">
          <h2 className="text-base font-bold text-[#1F2A24] mb-3.5">
            Metode serah terima
          </h2>

          {/* Delivery Method Options */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            {/* COD Tab */}
            <button
              type="button"
              onClick={() => handleChangeDeliveryMethod("COD")}
              className={`p-3.5 sm:p-4 rounded-xl text-left transition-all ${
                deliveryMethod === "COD"
                  ? "border-2 border-[#2F7D5B] bg-[#F9FCFA] shadow-xs"
                  : "border border-[#DCE6DF] bg-white hover:bg-gray-50"
              }`}
            >
              <div className="font-bold text-sm text-[#1F2A24]">COD</div>
              <div className="text-xs text-[#718096] mt-0.5">Cek barang langsung</div>
            </button>

            {/* Delivery Tab */}
            <button
              type="button"
              onClick={() => handleChangeDeliveryMethod("Delivery")}
              className={`p-3.5 sm:p-4 rounded-xl text-left transition-all ${
                deliveryMethod === "Delivery"
                  ? "border-2 border-[#2F7D5B] bg-[#F9FCFA] shadow-xs"
                  : "border border-[#DCE6DF] bg-white hover:bg-gray-50"
              }`}
            >
              <div className="font-bold text-sm text-[#1F2A24]">Delivery</div>
              <div className="text-xs text-[#718096] mt-0.5">Dikirim ke alamatmu</div>
            </button>
          </div>

          {/* Pencarian Lokasi */}
          <label className="text-xs font-bold text-[#1F2A24] block mb-1.5">
            {isCOD ? "Lokasi titik temu" : "Alamat pengiriman"}
          </label>
          <div className="flex flex-col sm:flex-row gap-2 mb-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={inputLokasi}
                onChange={handleInputLokasiChange}
                onFocus={() => {
                  if (inputLokasi.trim().length >= 3 && !lokasiTerpilih) setPencarianAktif(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleKonfirmasiLokasi();
                  }
                  if (e.key === "Escape") setPencarianAktif(false);
                }}
                placeholder={isCOD ? "Cari tempat, contoh: Royal Plaza Surabaya" : "Cari alamat, contoh: Jl. Raya Darmo"}
                autoComplete="off"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={pencarianAktif && inputLokasi.trim().length >= 3}
                aria-controls="checkout-rekomendasi-lokasi"
                className="w-full h-[46px] pl-10 pr-3.5 rounded-[10px] border border-[#DCE6DF] bg-[#FBFDFB] text-xs text-[#1F2A24] focus:outline-none focus:border-[#2F7D5B] focus:bg-white focus:ring-2 focus:ring-[#2F7D5B]/20"
              />
              <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A948E] pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
              </svg>

              {pencarianAktif && inputLokasi.trim().length >= 3 && (
                <div
                  id="checkout-rekomendasi-lokasi"
                  role="listbox"
                  className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden"
                >
                  {sedangMencariRekomendasi && (
                    <div className="px-4 py-3 text-xs text-[#718096] flex items-center gap-2">
                      <span className="w-3.5 h-3.5 border-2 border-gray-300 border-t-[#2F7D5B] rounded-full animate-spin" />
                      Mencari rekomendasi tempat...
                    </div>
                  )}
                  {!sedangMencariRekomendasi && errorRekomendasi && (
                    <div className="px-4 py-3 text-xs text-amber-700">{errorRekomendasi}</div>
                  )}
                  {!sedangMencariRekomendasi && !errorRekomendasi && rekomendasiLokasi.length === 0 && (
                    <div className="px-4 py-3 text-xs text-[#718096]">
                      Tidak ada rekomendasi. Tekan Enter untuk memakai teks yang kamu ketik.
                    </div>
                  )}
                  {!sedangMencariRekomendasi &&
                    rekomendasiLokasi.map((rekomendasi, idx) => {
                      const nama = rekomendasi.properties.name || rekomendasi.properties.street || "Lokasi tanpa nama";
                      const alamat = formatAlamatRekomendasi(rekomendasi.properties);
                      return (
                        <button
                          key={`${rekomendasi.properties.osm_type}-${rekomendasi.properties.osm_id}-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={idx === 0}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handlePilihRekomendasi(rekomendasi)}
                          className={`w-full px-4 py-3 flex items-start gap-3 text-left border-b border-gray-100 last:border-b-0 hover:bg-[#F3F8F5] transition-colors ${idx === 0 ? "bg-[#F9FCFA]" : ""}`}
                        >
                          <span className="mt-0.5 text-[#2F7D5B]">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 21s6-5.33 6-11a6 6 0 10-12 0c0 5.67 6 11 6 11z" />
                              <circle cx="12" cy="10" r="2" strokeWidth="2" />
                            </svg>
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-[#1F2A24] truncate">{nama}</span>
                            {alamat && <span className="block text-[11px] text-[#718096] mt-0.5 truncate">{alamat}</span>}
                          </span>
                        </button>
                      );
                    })}
                  {!sedangMencariRekomendasi && rekomendasiLokasi.length > 0 && (
                    <div className="px-4 py-2 bg-gray-50 text-[10px] text-gray-400 text-right">
                      Data lokasi © OpenStreetMap contributors
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleGunakanLokasiSaatIni}
              disabled={sedangMencariLokasi}
              className="h-[46px] px-4 rounded-[10px] border border-[#2F7D5B] bg-[#EAF5EF] text-[#2F7D5B] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#2F7D5B] hover:text-white transition-colors disabled:opacity-60 disabled:cursor-wait shrink-0"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="3" strokeWidth="2" />
                <path strokeLinecap="round" strokeWidth="2" d="M12 2v3m0 14v3M2 12h3m14 0h3" />
              </svg>
              {sedangMencariLokasi ? "Mencari lokasi..." : "Gunakan lokasi saat ini"}
            </button>
          </div>

          {pesanLokasi && (
            <p className={`text-[11px] mb-2 ${lokasiTerpilih ? "text-[#2F7D5B]" : "text-amber-700"}`} role="status">
              {pesanLokasi}
            </p>
          )}

          {/* Peta */}
          <div className="relative w-full h-52 sm:h-60 rounded-2xl bg-[#E8F1EC] border border-[#D5E5DC] overflow-hidden shadow-inner mt-3 mb-5">
            <iframe
              title="Peta lokasi"
              src={mapUrl}
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
            <div className="absolute bottom-3.5 left-3.5 right-3.5 sm:right-auto sm:max-w-[70%] bg-white/95 backdrop-blur-sm rounded-xl px-3.5 py-2 shadow-md border border-gray-100 z-20">
              <span className="text-[11px] font-bold text-[#1F2A24] block leading-tight">
                {isCOD ? "Titik temu" : "Alamat pengiriman"}
              </span>
              <span className="text-[10px] text-[#718096] block truncate">
                {lokasiTerpilih || (isCOD ? "Belum dipilih" : "Belum diisi")}
              </span>
            </div>
          </div>

          {/* Form Inputs */}
          <div className="space-y-4">
            <div>
              <label htmlFor="checkout-meeting-time" className="text-xs font-bold text-[#1F2A24] block mb-1.5">
                Tanggal & waktu pertemuan
              </label>
              <input
                id="checkout-meeting-time"
                type="datetime-local"
                value={meetingTime}
                min={waktuLokalSekarang()}
                onChange={(e) => {
                  setMeetingTime(e.target.value);
                  setFormError("");
                }}
                className="w-full h-[46px] px-3.5 rounded-[10px] border border-[#DCE6DF] bg-[#FBFDFB] text-xs text-[#1F2A24] cursor-pointer focus:outline-none focus:border-[#2F7D5B] focus:bg-white focus:ring-2 focus:ring-[#2F7D5B]/20"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#1F2A24] block mb-1.5">
                Catatan untuk penjual
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Saya memakai jaket hijau"
                className="w-full h-[46px] px-3.5 rounded-[10px] border border-[#DCE6DF] bg-[#FBFDFB] text-xs text-[#1F2A24] focus:outline-none focus:border-[#2F7D5B] focus:bg-white focus:ring-2 focus:ring-[#2F7D5B]/20"
              />
            </div>
          </div>
        </div>

        {/* 3. Ringkasan Pembayaran Card */}
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 sm:p-6 mb-8 shadow-xs">
          <h2 className="text-base font-bold text-[#1F2A24] mb-4">
            Ringkasan pembayaran
          </h2>

          <div className="space-y-2.5 text-xs sm:text-[13px] text-[#516057] pb-3 border-b border-gray-100">
            <div className="flex justify-between">
              <span>{isDealPrice ? "Harga barang (hasil negosiasi)" : "Harga barang"}</span>
              <span className="font-medium text-[#1F2A24]">{formatRp(rawPrice)}</span>
            </div>
            <div className="flex justify-between">
              <span>Biaya layanan</span>
              <span className="font-medium text-[#1F2A24]">Rp5.000</span>
            </div>
          </div>

          <div className="flex justify-between items-center py-3 text-sm sm:text-base font-bold text-[#1F2A24]">
            <span>Total</span>
            <span className="text-lg font-extrabold text-[#1F2A24]">
              Rp{totalPrice.toLocaleString("id-ID")}
            </span>
          </div>

          {/* Payment Method Selector */}
          <div className="mt-4 mb-5">
            <label className="text-xs font-bold text-[#1F2A24] block mb-1.5">
              Metode pembayaran
            </label>
            <div className="relative">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                disabled={isCOD}
                className="w-full h-[46px] px-3.5 pr-10 rounded-[10px] border border-[#DCE6DF] bg-[#FBFDFB] text-xs text-[#1F2A24] font-medium appearance-none focus:outline-none focus:border-[#2F7D5B] focus:bg-white focus:ring-2 focus:ring-[#2F7D5B]/20 cursor-pointer disabled:cursor-not-allowed disabled:bg-[#F1F5F2] disabled:text-[#516057]"
              >
                {isCOD ? (
                  <option value="COD">COD (Bayar di tempat)</option>
                ) : (
                  METODE_PEMBAYARAN_DELIVERY.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))
                )}
              </select>
              {!isCOD && (
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              )}
            </div>
            {isCOD && (
              <p className="text-[11px] text-[#718096] mt-1.5">
                Metode COD hanya bisa dibayar di tempat. Pilih Delivery untuk metode pembayaran lain.
              </p>
            )}
          </div>

          {/* Trust Notice */}
          <div className="w-full rounded-xl p-3.5 bg-[#EBF5EF] border border-[#D2E7DA] flex items-center gap-2.5 text-xs text-[#2F7D5B] mb-5">
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
            {isCOD ? (
              <div>
                <span className="font-bold block text-[#1F2A24]">Bayar langsung saat bertemu</span>
                <span className="text-[11px] text-[#516057]">Cek kondisi barang dulu, lalu bayar langsung ke penjual di titik temu.</span>
              </div>
            ) : (
              <div>
                <span className="font-bold block text-[#1F2A24]">Dana ditahan dengan aman</span>
                <span className="text-[11px] text-[#516057]">Penjual menerima dana setelah barang kamu konfirmasi diterima.</span>
              </div>
            )}
          </div>

          {formError && (
            <p className="text-xs text-red-600 font-semibold mb-3" role="alert">
              {formError}
            </p>
          )}

          {/* Bayar Sekarang Button */}
          <button
            type="button"
            onClick={handlePayNow}
            disabled={isProcessing}
            className="w-full py-4 rounded-xl bg-[#2F7D5B] hover:bg-[#25664a] active:scale-[0.99] text-white font-bold text-base shadow-md shadow-[#2F7D5B]/25 hover:shadow-lg transition-all text-center cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isProcessing ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
            ) : (
              <span>Bayar Sekarang</span>
            )}
          </button>
        </div>
      </main>

      {/* ================= FOOTER ================= */}
      <footer className="border-t border-[#E8EEEA] bg-white pt-8 pb-10">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pb-6">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center rounded-[11px] bg-[#2F7D5B] shadow-[0_6px_16px_rgba(47,125,91,0.22)] w-[35px] h-[35px]">
                <span className="text-[#FFF] text-[19px] font-extrabold leading-none">
                  T
                </span>
              </div>
              <span className="text-[#1F2A24] text-[20px] font-extrabold tracking-tight">
                TradeMe
              </span>
              <span className="text-sm text-[#718096] hidden md:inline ml-3">
                Memberi nilai baru pada barang lama.
              </span>
            </div>

            <div className="flex items-center gap-6 text-sm font-semibold text-[#516057]">
              <button
                type="button"
                onClick={onBack}
                className="hover:text-[#2F7D5B] transition-colors focus:outline-none"
              >
                Donasi
              </button>
              <button
                type="button"
                onClick={onBack}
                className="hover:text-[#2F7D5B] transition-colors focus:outline-none"
              >
                Profil
              </button>
              <button
                type="button"
                onClick={() => onLogout && onLogout()}
                className="hover:text-red-600 transition-colors focus:outline-none"
              >
                Keluar
              </button>
            </div>
          </div>

          <div className="text-xs text-[#8A948E] pt-2 border-t border-[#F0F4F1]">
            © {new Date().getFullYear()} TradeMe · Mendukung SDG 1: Tanpa Kemiskinan
          </div>
        </div>
      </footer>
    </div>
  );
}

