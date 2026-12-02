import React, { useState, useMemo, useEffect } from "react";
<<<<<<< HEAD
import api, { getImageUrl } from "./api/client";
=======
>>>>>>> c0074d205cd1fd99b1ba3b0985769b29c9768d4b
import "./TradeMeHome.css";
import { getPublishedProducts, STORE_EVENT } from "./utils/adminStore";
import { useUnreadChatCount } from "./utils/chat";

// Produk bawaan beranda. Sumber utamanya sekarang database (barang dengan kode 1..6, milik Budi);
// daftar ini hanya cadangan bila data dari server belum pernah termuat (mis. backend mati).

<<<<<<< HEAD
=======
const ALL_PRODUCTS = [
  {
    id: 1,
    title: "Sepeda Kota Vintage",
    category: "Jual",
    priceText: "Rp750.000",
    price: 750000,
    isExchange: false,
    location: "Wonokromo",
    condition: "Baik",
    image: "/images/vintage-bike.jpg",
    catType: "Kendaraan",
    priceRange: "> Rp500.000",
    status: "Membuka Penawaran", // negotiable
  },
  {
    id: 2,
    title: "Meja Makan Kayu Jati",
    category: "Tukar",
    priceText: "Terbuka untuk ditukar",
    price: 0,
    isExchange: true,
    location: "Rungkut",
    condition: "Sangat baik",
    image: "/images/meja-jati.jpg",
    catType: "Furnitur",
    priceRange: "Semua",
  },
  {
    id: 3,
    title: "Kursi Cafe Minimalis",
    category: "Lelang",
    priceText: "Mulai Rp280.000",
    price: 280000,
    isExchange: false,
    location: "Sukolilo",
    condition: "Baik",
    image: "/images/kursi-cafe.jpg",
    catType: "Furnitur",
    priceRange: "Rp250.000 - Rp500.000",
  },
  {
    id: 4,
    title: "Kamera Analog 35mm Vintage",
    category: "Jual",
    priceText: "Rp450.000",
    price: 450000,
    isExchange: false,
    location: "Tegalsari",
    condition: "Baik",
    image: "/images/hero-antique.jpg",
    catType: "Elektronik",
    priceRange: "Rp250.000 - Rp500.000",
    // tidak ada status = harga tetap (tidak negotiable)
  },
  {
    id: 5,
    title: "Gitar Akustik Klasik Yamaha",
    category: "Tukar",
    priceText: "Terbuka untuk ditukar",
    price: 0,
    isExchange: true,
    location: "Gubeng",
    condition: "Sangat baik",
    image: "/images/vintage-bike.jpg",
    catType: "Musik",
    priceRange: "Semua",
  },
  {
    id: 6,
    title: "Lampu Meja Art Deco Kuningan",
    category: "Lelang",
    priceText: "Mulai Rp180.000",
    price: 180000,
    isExchange: false,
    location: "Genteng",
    condition: "Baik",
    image: "/images/kursi-cafe.jpg",
    catType: "Dekorasi",
    priceRange: "< Rp250.000",
  },
];

>>>>>>> c0074d205cd1fd99b1ba3b0985769b29c9768d4b
export default function TradeMeHome({
  onNavigate,
  currentUser,
  onLogout,
  onSelectProduct,
}) {
  // State untuk data dari backend
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // State untuk filter UI
  const [activeTab, setActiveTab] = useState("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Kategori");
  const [selectedCondition, setSelectedCondition] = useState("Kondisi");
  const [selectedLocation, setSelectedLocation] = useState("Lokasi");
  const [selectedPrice, setSelectedPrice] = useState("Harga");
  const [currentCity, setCurrentCity] = useState("Surabaya");
  const [favorites, setFavorites] = useState({});
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showSideMenu, setShowSideMenu] = useState(false);
  const unreadChat = useUnreadChatCount(currentUser);

  // Tutup menu hamburger dengan tombol Escape
  useEffect(() => {
    if (!showSideMenu) return undefined;
    const onKey = (e) => e.key === "Escape" && setShowSideMenu(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showSideMenu]);

  // FETCH DATA DARI BACKEND SAAT KOMPONEN DIMUAT
  useEffect(() => {
    const fetchBarang = async () => {
      try {
        setIsLoading(true);
        setError(null);
        // Minta 100 barang sekaligus agar semua data tampil
        const response = await api.barangList({ limit: 100 });
        if (response.status === "success") {
          setProducts(response.data || []);
        } else {
          setError(response.message || "Gagal memuat data barang");
        }
      } catch (err) {
        console.error("Gagal mengambil data barang:", err);
        setError("Terjadi kesalahan jaringan. Pastikan backend berjalan.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchBarang();
  }, []);

  // MAPPING DATA BACKEND KE FORMAT UI
  const formattedProducts = useMemo(() => {
    return products.map((item) => ({
      id: item.barang_id,
      title: item.nama_barang,
      category: item.tipe_transaksi
        ? item.tipe_transaksi.charAt(0).toUpperCase() + item.tipe_transaksi.slice(1)
        : "Jual",
      price: item.harga || 0,
      priceText:
        item.tipe_transaksi === "tukar"
          ? "Terbuka untuk ditukar"
          : item.tipe_transaksi === "donasi"
            ? "Donasi Gratis"
            : new Intl.NumberFormat("id-ID", {
              style: "currency",
              currency: "IDR",
              minimumFractionDigits: 0
            }).format(item.harga || 0),
      isExchange: item.tipe_transaksi === "tukar",
      location: item.lokasi || "Lokasi tidak diketahui",
      condition: item.kondisi || "Kondisi tidak diketahui",
      image: getImageUrl(item.foto_barang),
      catType: item.nama_kategori || "Umum",
      priceRange: "Semua",
      status: item.status_barang === "tersedia" ? "Membuka Penawaran" : item.status_barang,
      deskripsi: item.deskripsi,
      pemilik_id: item.pemilik_id,
    }));
  }, [products]);

  const toggleFavorite = (id) => {
    setFavorites((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const toggleDropdown = (name) => {
    setActiveDropdown(activeDropdown === name ? null : name);
  };

<<<<<<< HEAD
  // LOGIKA FILTER
  const filteredItems = useMemo(() => {
    return formattedProducts.filter((item) => {
=======
  // Barang unggahan yang disetujui admin; diperbarui saat admin mengubah kurasi (tab ini / tab lain)
  const [uploadedProducts, setUploadedProducts] = useState(getPublishedProducts);
  useEffect(() => {
    const refresh = () => setUploadedProducts(getPublishedProducts());
    window.addEventListener(STORE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(STORE_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const filteredItems = useMemo(() => {
    const fromServer = uploadedProducts.some((p) => typeof p.id === "number");
    return [...uploadedProducts, ...(fromServer ? [] : ALL_PRODUCTS)].filter((item) => {
>>>>>>> c0074d205cd1fd99b1ba3b0985769b29c9768d4b
      // Tab filter
      if (activeTab !== "Semua" && item.category !== activeTab) {
        return false;
      }
      // Search
      if (
        searchQuery &&
        !item.title.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !item.location.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      // Dropdown category
      if (selectedCategory !== "Kategori" && item.catType !== selectedCategory) {
        return false;
      }
      // Dropdown condition
      if (selectedCondition !== "Kondisi" && item.condition !== selectedCondition) {
        return false;
      }
      // Dropdown location
      if (selectedLocation !== "Lokasi" && item.location !== selectedLocation) {
        return false;
      }
      // Dropdown price
      if (selectedPrice !== "Harga") {
        if (selectedPrice === "< Rp250.000" && item.price >= 250000) return false;
        if (selectedPrice === "Rp250.000 - Rp500.000" && (item.price < 250000 || item.price > 500000)) return false;
        if (selectedPrice === "> Rp500.000" && item.price <= 500000) return false;
      }
      return true;
    });
  }, [
<<<<<<< HEAD
    formattedProducts,
=======
    uploadedProducts,
>>>>>>> c0074d205cd1fd99b1ba3b0985769b29c9768d4b
    activeTab,
    searchQuery,
    selectedCategory,
    selectedCondition,
    selectedLocation,
    selectedPrice,
  ]);

  const getBadgeClass = (category) => {
    switch (category) {
      case "Jual":
        return "tm-badge-category tm-badge-jual";
      case "Tukar":
        return "tm-badge-category tm-badge-tukar";
      case "Lelang":
        return "tm-badge-category tm-badge-lelang";
      case "Donasi":
        return "tm-badge-category tm-badge-donasi";
      default:
        return "tm-badge-category";
    }
  };

  // Handler untuk klik kartu barang
  const handleCardClick = (item) => {
    if (onSelectProduct) {
      onSelectProduct(item);
    } else if (onNavigate) {
      if (item.category === "Lelang") {
        onNavigate("lelang_detail", { product: item });
      } else {
        onNavigate("detail", { product: item });
      }
    }
  };

  return (
    <div
      className="tm-app"
      onClick={() => {
        setActiveDropdown(null);
      }}
    >
      {/* ================= NAVBAR ================= */}
      <header className="tm-header">
        <div className="tm-nav-container">
          <div className="tm-brand">
            <div className="tm-brand-logo">T</div>
            <span className="tm-brand-name">TradeMe</span>
          </div>

          <div className="tm-nav-right">
            <button
              className="tm-btn-upload"
              onClick={() => onNavigate && onNavigate("unggah")}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>Unggah Barang</span>
            </button>

<<<<<<< HEAD
=======
            {/* Chat & Profil: muncul di kiri hamburger saat menu dibuka */}
            {showSideMenu && (
            <div id="tm-nav-menu" className="tm-nav-reveal">
            {/* Chat with notification */}
>>>>>>> c0074d205cd1fd99b1ba3b0985769b29c9768d4b
            <div
              className="tm-nav-link cursor-pointer"
              onClick={() => onNavigate && onNavigate("chat")}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
              {unreadChat > 0 && (
                <span className="tm-badge-notification" aria-label={`${unreadChat} chat belum dibaca`}>
                  {unreadChat > 99 ? "99+" : unreadChat}
                </span>
              )}
              <span className="tm-nav-text">Chat</span>
            </div>

            <div className="relative">
              <button
                type="button"
                className="tm-nav-link tm-profile-link"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowProfileMenu((prev) => !prev);
                }}
              >
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
                </svg>
                <span className="tm-nav-text">
                  {currentUser
                    ? (currentUser.nama || currentUser.fullName)?.split(" ")[0] || "Profil"
                    : "Profil"}
                </span>
              </button>

              {showProfileMenu && (
                <div
                  className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-xl border border-gray-100 p-3 z-50 text-left animate-fadeIn"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-3 py-2 border-b border-gray-100 mb-2">
                    <p className="text-xs text-gray-500 font-medium">Masuk sebagai</p>
                    <p className="text-sm font-bold text-gray-900 truncate">
                      {currentUser?.nama || currentUser?.fullName || "Pengguna TradeMe"}
                    </p>
                    <p className="text-xs text-emerald-700 font-semibold truncate">
                      {currentUser?.email || "user@trademe.com"}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      if (onNavigate) onNavigate("profile");
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors mb-1"
                  >
                    <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <span>Halaman Profil</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      if (onLogout) onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    <span>Keluar (Logout)</span>
                  </button>
                </div>
              )}
            </div>
            </div>
            )}

            <button
              aria-label={showSideMenu ? "Tutup menu" : "Buka menu"}
              aria-expanded={showSideMenu}
              aria-controls="tm-nav-menu"
              className="tm-menu-toggle"
              onClick={(e) => {
                e.stopPropagation();
                setShowProfileMenu(false);
                setShowSideMenu((open) => !open);
              }}
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {showSideMenu ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 6.5h16M4 12h16M4 17.5h16" />}
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* ================= MAIN CONTENT ================= */}
      <main className="tm-main">
        {/* ================= HERO CARD ================= */}
        <section className="tm-hero-card">
          <div className="tm-hero-content">
            <div className="tm-hero-tag">BARANG LAMA, MANFAAT BARU</div>

            <h1 className="tm-hero-title">
              Beri barang kesempatan{" "}
              <span className="tm-hero-highlight">kedua.</span>
            </h1>

            <p className="tm-hero-desc">
              Jual, tukar, lelang, atau donasikan barang layak pakai. Lebih hemat
              untuk sesama, lebih baik untuk bumi.
            </p>

            <div className="tm-hero-actions">
              <button
                className="tm-btn-primary"
                onClick={() => {
                  const el = document.getElementById("temukan-pilihanmu");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <span>Jelajahi Barang</span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>

              <button
                onClick={() => onNavigate && onNavigate("donasi")}
                className="tm-btn-secondary"
              >
                Mulai Berdonasi
              </button>
            </div>

            <div className="tm-hero-stats">
              <div className="tm-stat-item">
                <span className="tm-stat-number">12.480+</span>
                <span className="tm-stat-label">
                  barang mendapat pemilik baru
                </span>
              </div>

              <div className="tm-stat-divider" />

              <div className="tm-stat-item">
                <span className="tm-stat-number">2.150+</span>
                <span className="tm-stat-label">donasi tersalurkan</span>
              </div>
            </div>
          </div>

          <div className="tm-hero-media">
            <img
              src="/images/hero-antique.jpg"
              alt="Koleksi furnitur vintage dan barang antik layak pakai"
              className="tm-hero-img"
            />

            <div className="tm-hero-gradient-overlay" />

            <div className="tm-escrow-badge">
              <div className="tm-escrow-icon-box">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#276B4E"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>
              <div>
                <p className="tm-escrow-title">Aman &amp; Terverifikasi</p>
                <p className="tm-escrow-subtitle">
                  Transaksi dilindungi escrow
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================= SECTION: TEMUKAN PILIHANMU ================= */}
        <section id="temukan-pilihanmu">
          <div className="tm-section-kicker">TEMUKAN PILIHANMU</div>

          <div className="tm-section-header">
            <h2 className="tm-section-title">Barang terbaru di dekatmu</h2>

            <button
              className="tm-location-pill"
              onClick={(e) => {
                e.stopPropagation();
                setCurrentCity((prev) =>
                  prev === "Surabaya" ? "Jakarta" : "Surabaya"
                );
              }}
              title="Klik untuk ubah kota"
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#276B4E"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>{currentCity}</span>
            </button>
          </div>

          <div className="tm-filters-row">
            <div className="tm-tabs-group">
              {["Semua", "Jual", "Tukar", "Lelang"].map((tab) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    className={`tm-tab-btn ${isActive ? "active" : ""}`}
                    onClick={() => setActiveTab(tab)}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>

            <div
              className="tm-search-box"
              onClick={(e) => e.stopPropagation()}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#8C9890"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="text"
                placeholder="Cari barang..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="tm-search-input"
              />
              {searchQuery && (
                <button
                  className="tm-search-clear"
                  onClick={() => setSearchQuery("")}
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="tm-secondary-filters-row">
            <div className="tm-dropdown-group">
              <div
                className="tm-dropdown-wrapper"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  className="tm-dropdown-btn"
                  onClick={() => toggleDropdown("kategori")}
                >
                  <span>{selectedCategory}</span>
                  <svg
                    width="10"
                    height="6"
                    viewBox="0 0 10 6"
                    fill="none"
                    stroke="#516057"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 1l4 4 4-4" />
                  </svg>
                </button>
                {activeDropdown === "kategori" && (
                  <div className="tm-dropdown-menu">
                    {[
                      "Kategori",
                      "Furnitur",
                      "Kendaraan",
                      "Elektronik",
                      "Dekorasi",
                      "Musik",
                      "Peralatan",
                    ].map((opt) => (
                      <div
                        key={opt}
                        className={`tm-dropdown-item ${selectedCategory === opt ? "selected" : ""
                          }`}
                        onClick={() => {
                          setSelectedCategory(opt);
                          setActiveDropdown(null);
                        }}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="tm-dropdown-wrapper"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  className="tm-dropdown-btn"
                  onClick={() => toggleDropdown("kondisi")}
                >
                  <span>{selectedCondition}</span>
                  <svg
                    width="10"
                    height="6"
                    viewBox="0 0 10 6"
                    fill="none"
                    stroke="#516057"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 1l4 4 4-4" />
                  </svg>
                </button>
                {activeDropdown === "kondisi" && (
                  <div className="tm-dropdown-menu">
                    {["Kondisi", "Sangat baik", "Baik", "Cukup baik"].map(
                      (opt) => (
                        <div
                          key={opt}
                          className={`tm-dropdown-item ${selectedCondition === opt ? "selected" : ""
                            }`}
                          onClick={() => {
                            setSelectedCondition(opt);
                            setActiveDropdown(null);
                          }}
                        >
                          {opt}
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              <div
                className="tm-dropdown-wrapper"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  className="tm-dropdown-btn"
                  onClick={() => toggleDropdown("lokasi")}
                >
                  <span>{selectedLocation}</span>
                  <svg
                    width="10"
                    height="6"
                    viewBox="0 0 10 6"
                    fill="none"
                    stroke="#516057"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 1l4 4 4-4" />
                  </svg>
                </button>
                {activeDropdown === "lokasi" && (
                  <div className="tm-dropdown-menu">
                    {[
                      "Lokasi",
                      "Wonokromo",
                      "Rungkut",
                      "Sukolilo",
                      "Tegalsari",
                      "Gubeng",
                      "Genteng",
                      "Wonocolo",
                      "Sawahan",
                    ].map((opt) => (
                      <div
                        key={opt}
                        className={`tm-dropdown-item ${selectedLocation === opt ? "selected" : ""
                          }`}
                        onClick={() => {
                          setSelectedLocation(opt);
                          setActiveDropdown(null);
                        }}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div
                className="tm-dropdown-wrapper"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  className="tm-dropdown-btn"
                  onClick={() => toggleDropdown("harga")}
                >
                  <span>{selectedPrice}</span>
                  <svg
                    width="10"
                    height="6"
                    viewBox="0 0 10 6"
                    fill="none"
                    stroke="#516057"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M1 1l4 4 4-4" />
                  </svg>
                </button>
                {activeDropdown === "harga" && (
                  <div className="tm-dropdown-menu">
                    {[
                      "Harga",
                      "< Rp250.000",
                      "Rp250.000 - Rp500.000",
                      "> Rp500.000",
                    ].map((opt) => (
                      <div
                        key={opt}
                        className={`tm-dropdown-item ${selectedPrice === opt ? "selected" : ""
                          }`}
                        onClick={() => {
                          setSelectedPrice(opt);
                          setActiveDropdown(null);
                        }}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="tm-items-count">
              {filteredItems.length} barang ditemukan
            </div>
          </div>

          {/* ================= CARDS GRID ================= */}
          <div className="tm-cards-grid">
            {isLoading ? (
              <div className="tm-empty-state" style={{ gridColumn: "1 / -1" }}>
                <p className="tm-empty-text">Memuat katalog barang...</p>
              </div>
            ) : error ? (
              <div className="tm-empty-state" style={{ gridColumn: "1 / -1" }}>
                <p className="tm-empty-text text-red-500">{error}</p>
                <button
                  className="tm-reset-btn"
                  onClick={() => window.location.reload()}
                >
                  Coba Lagi
                </button>
              </div>
            ) : (
              filteredItems.map((item) => {
                const isFav = favorites[item.id];
                return (
                  <div
                    key={item.id}
                    className="tm-card cursor-pointer"
                    onClick={() => handleCardClick(item)}
                  >
                    <div className="tm-card-media">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="tm-card-img"
                      />

                      <div className={getBadgeClass(item.category)}>
                        {item.category}
                      </div>
<<<<<<< HEAD
=======
                      {item.status && (
                        <p className="text-xs font-semibold text-[#2F7D5B] mt-1">{item.status}</p>
                      )}
                    </div>
>>>>>>> c0074d205cd1fd99b1ba3b0985769b29c9768d4b

                      <button
                        className="tm-fav-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(item.id);
                        }}
                        aria-label="Favorit"
                        title={isFav ? "Hapus dari favorit" : "Tambah ke favorit"}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill={isFav ? "#E11D48" : "none"}
                          stroke={isFav ? "#E11D48" : "#243229"}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                        </svg>
                      </button>
                    </div>

                    <div className="tm-card-body">
                      <div>
                        <h3 className="tm-card-title">{item.title}</h3>

                        <div className="tm-card-price">
                          {item.isExchange ? (
                            <span className="tm-price-exchange">
                              {item.priceText}
                            </span>
                          ) : (
                            <span className="tm-price-val">{item.priceText}</span>
                          )}
                        </div>
                      </div>

                      <div className="tm-card-footer">
                        <div className="tm-card-location">
                          <svg
                            width="11"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="#79877F"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                            <circle cx="12" cy="10" r="3" />
                          </svg>
                          <span>{item.location}</span>
                        </div>

                        <span className="tm-card-condition">
                          {item.condition}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {!isLoading && !error && filteredItems.length === 0 && (
              <div className="tm-empty-state" style={{ gridColumn: "1 / -1" }}>
                <p className="tm-empty-text">
                  Tidak ada barang yang cocok dengan filter yang dipilih.
                </p>
                <button
                  className="tm-reset-btn"
                  onClick={() => {
                    setActiveTab("Semua");
                    setSearchQuery("");
                    setSelectedCategory("Kategori");
                    setSelectedCondition("Kondisi");
                    setSelectedLocation("Lokasi");
                    setSelectedPrice("Harga");
                  }}
                >
                  Reset Semua Filter
                </button>
              </div>
            )}
          </div>
        </section>

        <footer className="tm-footer">
          <p>© 2026 TradeMe · Memberi nilai baru pada barang lama.</p>
        </footer>
      </main>
    </div>
  );
}