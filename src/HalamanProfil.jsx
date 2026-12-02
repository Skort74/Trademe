import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./HalamanProfil.css";
import { getAdminItems, STORE_EVENT, transactions as transactionStore } from "./utils/adminStore";
import { compressImage } from "./utils/image";
import BarangDetailModal from "./BarangDetailModal";
import { useUnreadChatCount } from "./utils/chat";

function formatRupiah(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return `Rp${number.toLocaleString("id-ID")}`;
}

function formatWaktu(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function TransactionDetail({ trx }) {
  const rows = [
    ["Kode transaksi", trx.code],
    ["Penjual", trx.sellerName],
    ["Tanggal pesanan", formatWaktu(trx.createdAt)],
    ["Metode serah terima", trx.deliveryMethod],
    [trx.deliveryMethod === "Delivery" ? "Alamat pengiriman" : "Titik temu", trx.meetingLocation],
    ["Waktu pertemuan", formatWaktu(trx.meetingTime)],
    ["Metode pembayaran", trx.paymentMethod],
  ].filter(([, value]) => value);

  const priceRows = [
    ["Harga barang", formatRupiah(trx.amount)],
    ["Biaya layanan", formatRupiah(trx.serviceFee)],
  ].filter(([, value]) => value && trx.amount != null);
  const total = trx.total != null ? formatRupiah(trx.total) : null;

  return (
    <>
      {rows.length > 0 && (
        <dl className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#E8EDE9] bg-[#F8FAF9] p-4 text-xs sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[#7A8780]">{label}</dt>
              <dd className="mt-0.5 font-bold text-[#1F2A24] break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(priceRows.length > 0 || total) && (
        <div className="mt-4 rounded-xl border border-[#E8EDE9] p-4 text-xs">
          <p className="mb-2 text-[11px] font-bold text-[#56635B]">Ringkasan pembayaran</p>
          {priceRows.map(([label, value]) => (
            <div key={label} className="flex justify-between py-1 text-[#516057]">
              <span>{label}</span>
              <span className="font-medium text-[#1F2A24]">{value}</span>
            </div>
          ))}
          {total && (
            <div className="mt-1 flex justify-between border-t border-[#E8EDE9] pt-2 text-sm font-bold text-[#1F2A24]">
              <span>Total</span>
              <span>{total}</span>
            </div>
          )}
        </div>
      )}

      {trx.notes && (
        <div className="mt-4">
          <p className="mb-1 text-[11px] font-bold text-[#56635B]">Catatan untuk penjual</p>
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#1F2A24]">{trx.notes}</p>
        </div>
      )}
    </>
  );
}

function getInitials(name = "Pengguna TradeMe") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

// Status yang masih menunggu (Menunggu COD/Pertemuan/Pembayaran, Dalam kurasi) tampil kuning
const isWaiting = (status) => /^menunggu/i.test(status || "") || status === "Dalam kurasi";

function StatusBadge({ children }) {
  return <span className={`tp-status${isWaiting(children) ? " tp-status-waiting" : ""}`}>{children}</span>;
}

export default function HalamanProfil({
  onNavigate,
  currentUser,
  initialSection,
  onUpdateProfile,
  onLogout,
}) {
  const getListings = useCallback(() => {
    const username = currentUser?.username;
    const fullName = currentUser?.fullName;
    const uploaded = getAdminItems()
      .filter((item) =>
        // Barang yang pernah diedit admin sebelum perbaikan bisa kehilangan pemilikId → cocokkan lewat nama
        username && item.pemilikId
          ? item.pemilikId === username
          : !!fullName && item.pemilik === fullName
      )
      .map((item) => ({
        id: `uploaded-${item.id}`,
        name: item.barang,
        type: item.jenis,
        status: item.kurasi === "Menunggu" ? "Dalam kurasi" : item.kurasi,
        image: item.image,
        condition: item.kondisi,
        location: item.lokasi,
        description: item.deskripsi,
        recipient: item.penerima,
        price: item.harga,
        owner: item.pemilik,
        note: item.catatan,
      }));

    // Barang hasil beli/tukar tidak ditampilkan di sini; tercatat di Riwayat Transaksi
    return uploaded;
  }, [currentUser?.fullName, currentUser?.username]);

  const [listings, setListings] = useState(getListings);
  const [isEditing, setIsEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [selectedListing, setSelectedListing] = useState(null);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const unreadChat = useUnreadChatCount(currentUser);

  // Transaksi milik user yang tersimpan dari halaman checkout
  const getTransactions = useCallback(() => {
    const username = currentUser?.username;
    const saved = transactionStore
      .all()
      .filter(
        (trx) =>
          username &&
          (trx.buyerId === username || (trx.category === "Tukar" && trx.sellerId === username))
      )
      .map((trx) => ({
        id: trx.id,
        code: trx.id,
        name: trx.itemTitle,
        type: trx.category === "Tukar" ? "Tukar" : "Pembelian",
        status: trx.status,
        image: trx.itemImage,
        sellerName: trx.sellerName,
        amount: trx.amount,
        serviceFee: trx.serviceFee,
        total: trx.total,
        deliveryMethod: trx.deliveryMethod,
        paymentMethod: trx.paymentMethod,
        meetingTime: trx.meetingTime,
        meetingLocation: trx.meetingLocation,
        notes: trx.notes,
        createdAt: trx.createdAt,
      }));
    return saved;
  }, [currentUser?.username]);

  const [transactionRows, setTransactionRows] = useState(getTransactions);

  useEffect(() => {
    const refresh = () => setTransactionRows(getTransactions());
    refresh();
    window.addEventListener(STORE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(STORE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [getTransactions]);

  const [form, setForm] = useState({
    fullName: currentUser?.fullName || "Pengguna TradeMe",
    phone: currentUser?.phone || "",
    location: currentUser?.location || "Surabaya, Jawa Timur",
    profilePhoto: currentUser?.profilePhoto || "",
  });
  const listingsRef = useRef(null);
  const transactionsRef = useRef(null);

  useEffect(() => {
    const refreshListings = () => setListings(getListings());
    refreshListings();
    window.addEventListener(STORE_EVENT, refreshListings);
    window.addEventListener("storage", refreshListings);
    return () => {
      window.removeEventListener(STORE_EVENT, refreshListings);
      window.removeEventListener("storage", refreshListings);
    };
  }, [getListings]);

  useEffect(() => {
    if (initialSection === "listings") {
      listingsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (initialSection === "transactions") {
      // Tunggu scroll-ke-atas dari navigasi selesai, lalu gulir ke Riwayat Transaksi
      const timer = setTimeout(() => {
        transactionsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 350);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [initialSection]);

  const profile = useMemo(
    () => ({
      fullName: currentUser?.fullName || "Pengguna TradeMe",
      email: currentUser?.email || "Email belum tersedia",
      phone: currentUser?.phone || "Nomor telepon belum ditambahkan",
      location: currentUser?.location || "Surabaya, Jawa Timur",
      profilePhoto: currentUser?.profilePhoto || "",
    }),
    [currentUser]
  );

  const openEditForm = () => {
    setForm({
      fullName: profile.fullName,
      phone: currentUser?.phone || "",
      location: profile.location,
      profilePhoto: profile.profilePhoto,
    });
    setPhotoError("");
    setSaved(false);
    setIsEditing(true);
  };

  const selectProfilePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!/^image\/(jpe?g|png)$/.test(file.type)) {
      setPhotoError("Gunakan foto berformat JPG, JPEG, atau PNG.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Ukuran foto maksimal 5 MB.");
      return;
    }

    setIsProcessingPhoto(true);
    setPhotoError("");
    try {
      const profilePhoto = await compressImage(file, 400, 0.8);
      setForm((value) => ({ ...value, profilePhoto }));
    } catch (error) {
      setPhotoError("Foto gagal diproses. Silakan pilih foto lain.");
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const saveProfile = (event) => {
    event.preventDefault();
    onUpdateProfile?.({
      fullName: form.fullName.trim(),
      phone: form.phone.trim(),
      location: form.location.trim(),
      profilePhoto: form.profilePhoto,
    });
    setIsEditing(false);
    setSaved(true);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    onNavigate?.("home", { searchQuery: search.trim() });
  };

  return (
    <div className="tp-page">
      <header className="tp-header">
        <div className="tp-nav">
          <button className="tp-brand" type="button" onClick={() => onNavigate?.("home")}>
            <span className="tp-brand-mark">T</span>
            <span className="tp-brand-name">TradeMe</span>
          </button>

          <form className="tp-search" onSubmit={submitSearch}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari barang di Surabaya..."
              aria-label="Cari barang"
            />
          </form>

          <nav className="tp-actions" aria-label="Navigasi utama">
            <button className="tp-nav-action" type="button" onClick={() => onNavigate?.("chat")}>
              <span className="tp-chat-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />
                </svg>
                {unreadChat > 0 && (
                  <span className="tp-notification" aria-label={`${unreadChat} chat belum dibaca`}>
                    {unreadChat > 99 ? "99+" : unreadChat}
                  </span>
                )}
              </span>
              <span className="tp-action-label">Chat</span>
            </button>

            <button className="tp-nav-action tp-active-profile" type="button">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
              </svg>
              <span className="tp-action-label">{profile.fullName.split(" ")[0]}</span>
            </button>
          </nav>
        </div>
      </header>

      <main className="tp-main">
        <section className="tp-profile-card">
          <div className={`tp-avatar ${profile.profilePhoto ? "tp-avatar-photo" : ""}`} aria-hidden="true">
            {profile.profilePhoto ? (
              <img src={profile.profilePhoto} alt="" />
            ) : (
              getInitials(profile.fullName)
            )}
          </div>

          <div className="tp-identity">
            <div className="tp-verified">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3 14 5.1l2.9-.1.8 2.8 2.4 1.7-1 2.7 1 2.7-2.4 1.7-.8 2.8-2.9-.1L12 21l-2-2.1-2.9.1-.8-2.8-2.4-1.7 1-2.7-1-2.7 2.4-1.7.8-2.8 2.9.1Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              Akun terverifikasi
            </div>
            <h1>{profile.fullName}</h1>
            <p>{profile.email} <span>•</span> {profile.phone}</p>
            <p className="tp-location">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              {profile.location}
            </p>
          </div>

          <button className="tp-outline-button" type="button" onClick={openEditForm}>
            Ubah Profil
          </button>
        </section>

        {saved && (
          <div className="tp-success" role="status">
            Profil berhasil diperbarui.
          </div>
        )}

        <section ref={listingsRef} className="tp-section-card">
          <div className="tp-section-heading">
            <div>
              <p className="tp-kicker">BARANG MILIKKU</p>
              <h2>Barang Saya</h2>
              <p className="tp-section-desc">
                Barang yang kamu unggah untuk dijual, ditukar, dilelang, atau didonasikan, beserta status
                kurasinya dari admin.
              </p>
            </div>
            <button className="tp-upload tp-section-upload" type="button" onClick={() => onNavigate?.("unggah")}>
              <span aria-hidden="true">＋</span> Unggah Barang
            </button>
          </div>

          <div className="tp-table-wrap">
            <table className="tp-table">
              <thead>
                <tr>
                  <th>Barang</th>
                  <th>Jenis</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {listings.map((item) => (
                  <tr key={item.id}>
                    <td className="tp-item-name">{item.name}</td>
                    <td>{item.type}</td>
                    <td><StatusBadge>{item.status}</StatusBadge></td>
                    <td>
                      <div className="tp-row-actions">
                        <button type="button" onClick={() => setSelectedListing(item)}>Lihat</button>
                      </div>
                    </td>
                  </tr>
                ))}
                {listings.length === 0 && (
                  <tr>
                    <td className="tp-empty" colSpan="4">Belum ada barang yang ditampilkan.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section ref={transactionsRef} className="tp-section-card">
          <div className="tp-section-heading">
            <div>
              <p className="tp-kicker">AKTIVITAS TERBARU</p>
              <h2>Riwayat Transaksi</h2>
              <p className="tp-section-desc">
                Barang yang kamu beli atau tukar, beserta status pembayaran dan serah terima barangnya.
              </p>
            </div>
          </div>

          <div className="tp-table-wrap">
            <table className="tp-table tp-transaction-table">
              <thead>
                <tr>
                  <th>Barang</th>
                  <th>Jenis</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {transactionRows.map((item) => (
                  <tr key={item.id}>
                    <td className="tp-item-name">{item.name}</td>
                    <td>{item.type}</td>
                    <td><StatusBadge>{item.status}</StatusBadge></td>
                    <td>
                      <button className="tp-view-button" type="button" onClick={() => setSelectedTransaction(item)}>
                        Lihat
                      </button>
                    </td>
                  </tr>
                ))}
                {transactionRows.length === 0 && (
                  <tr>
                    <td className="tp-empty" colSpan="4">Belum ada transaksi.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <button className="tp-logout" type="button" onClick={onLogout}>
          Keluar dari akun <span aria-hidden="true">→</span>
        </button>
      </main>

      <BarangDetailModal
        item={selectedListing}
        onClose={() => setSelectedListing(null)}
        eyebrow="DETAIL UNGGAHAN"
      />

      <BarangDetailModal
        item={
          selectedTransaction && {
            name: selectedTransaction.name,
            type: selectedTransaction.type,
            status: selectedTransaction.status,
            image: selectedTransaction.image,
          }
        }
        onClose={() => setSelectedTransaction(null)}
        eyebrow="DETAIL TRANSAKSI"
      >
        {selectedTransaction && <TransactionDetail trx={selectedTransaction} />}
      </BarangDetailModal>

      {isEditing && (
        <div className="tp-modal-backdrop" role="presentation" onMouseDown={() => setIsEditing(false)}>
          <section
            className="tp-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-profile-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="tp-modal-heading">
              <div>
                <p className="tp-kicker">INFORMASI AKUN</p>
                <h2 id="edit-profile-title">Ubah Profil</h2>
              </div>
              <button type="button" aria-label="Tutup" onClick={() => setIsEditing(false)}>×</button>
            </div>

            <form onSubmit={saveProfile}>
              <div className="tp-photo-editor">
                <div className={`tp-photo-preview ${form.profilePhoto ? "has-photo" : ""}`}>
                  {form.profilePhoto ? (
                    <img src={form.profilePhoto} alt="Preview foto profil" />
                  ) : (
                    getInitials(form.fullName)
                  )}
                </div>
                <div className="tp-photo-controls">
                  <label className="tp-photo-upload" htmlFor="profile-photo-input">
                    {isProcessingPhoto ? "Memproses..." : form.profilePhoto ? "Ganti Foto" : "Unggah Foto"}
                  </label>
                  <input
                    id="profile-photo-input"
                    className="tp-profile-photo-input"
                    type="file"
                    accept="image/png,image/jpeg"
                    disabled={isProcessingPhoto}
                    onChange={selectProfilePhoto}
                  />
                  {form.profilePhoto && (
                    <button
                      className="tp-photo-remove"
                      type="button"
                      onClick={() => {
                        setForm((value) => ({ ...value, profilePhoto: "" }));
                        setPhotoError("");
                      }}
                    >
                      Hapus
                    </button>
                  )}
                  <p>JPG atau PNG, maksimal 5 MB.</p>
                </div>
              </div>
              {photoError && <p className="tp-photo-error" role="alert">{photoError}</p>}

              <label>
                Nama lengkap
                <input
                  required
                  value={form.fullName}
                  onChange={(event) => setForm((value) => ({ ...value, fullName: event.target.value }))}
                />
              </label>
              <label>
                Nomor telepon
                <input
                  value={form.phone}
                  onChange={(event) => setForm((value) => ({ ...value, phone: event.target.value }))}
                  placeholder="Contoh: 0812 3456 7890"
                />
              </label>
              <label>
                Lokasi
                <input
                  required
                  value={form.location}
                  onChange={(event) => setForm((value) => ({ ...value, location: event.target.value }))}
                />
              </label>

              <div className="tp-modal-actions">
                <button className="tp-cancel" type="button" onClick={() => setIsEditing(false)}>Batal</button>
                <button className="tp-save" type="submit" disabled={isProcessingPhoto}>Simpan Perubahan</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
