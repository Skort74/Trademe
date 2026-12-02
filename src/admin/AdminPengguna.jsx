import React, { useState, useEffect } from "react";
import {
  getRegisteredUsers,
  updateRegisteredUser,
  deleteRegisteredUser,
  resetUserPassword,
  syncRegisteredUsers,
} from "../utils/auth";
import { transactions } from "../utils/adminStore";
import { getOffers } from "../utils/negotiation";
import {
  Card, CardHeader, TwoColumn, SearchInput, SelectFilter, Table, Row, Cell, Badge, Button,
  DetailPanel, InfoList, ConfirmModal, Modal, Field, inputCls, useStoreData, fmtDate, initials, matches,
} from "./AdminUI";

const userStatus = (u) => u.status || "Aktif";

export default function AdminPengguna({ notify }) {
  const [users, refresh] = useStoreData(getRegisteredUsers);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("Semua");
  const [status, setStatus] = useState("Semua");
  const [selected, setSelected] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  // Atur ulang password
  const [resetFor, setResetFor] = useState(null); // user yang sedang diatur ulang
  const [newPassword, setNewPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetting, setResetting] = useState(false);
  const [confirm, setConfirm] = useState(null); // { type: "status" | "delete", user }

  const filtered = users.filter(
    (u) =>
      matches(q, u.fullName, u.email, u.username) &&
      (role === "Semua" || (u.role || "user") === role) &&
      (status === "Semua" || userStatus(u) === status)
  );
  const sel = users.find((u) => u.username === selected) || null;
  // Sembunyikan lagi password setiap ganti pengguna
  useEffect(() => setShowPassword(false), [selected]);

  const openReset = (user) => {
    setResetFor(user);
    setNewPassword("");
    setResetError("");
  };

  const submitReset = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) return setResetError("Password minimal 8 karakter.");
    setResetting(true);
    const result = await resetUserPassword(resetFor.username, newPassword);
    setResetting(false);
    if (!result.ok) return setResetError(result.message || "Gagal mengatur ulang password.");
    notify("update", `Password ${resetFor.fullName || resetFor.username} berhasil diatur ulang.`);
    setResetFor(null);
    await syncRegisteredUsers(); // agar password baru langsung bisa dilihat
    refresh();
  };
  // Akun admin tidak bisa dinonaktifkan / dihapus dari sini
  const isAdminAccount = sel?.role === "admin";

  const runConfirm = () => {
    const { type, user } = confirm;
    const name = user.fullName || user.username;
    if (type === "status") {
      const next = userStatus(user) === "Aktif" ? "Nonaktif" : "Aktif";
      updateRegisteredUser(user.username, { status: next });
      notify(next === "Aktif" ? "setujui" : "tolak", `Akun ${name} sekarang ${next.toLowerCase()}.`);
    } else {
      deleteRegisteredUser(user.username);
      setSelected(null);
      notify("delete", `Akun ${name} berhasil dihapus.`);
    }
    setConfirm(null);
    refresh();
  };

  const confirmText = () => {
    if (!confirm) return {};
    const { type, user } = confirm;
    const name = user.fullName || user.username;
    if (type === "status")
      return userStatus(user) === "Aktif"
        ? { title: "Nonaktifkan Akun?", message: `${name} tidak akan bisa masuk sampai akunnya diaktifkan kembali.`, danger: true }
        : { title: "Aktifkan Akun?", message: `${name} akan bisa masuk kembali.` };
    return { title: "Hapus Akun?", message: `Akun ${name} akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`, danger: true };
  };

  const userTx = sel ? transactions.all().filter((t) => t.buyerId === sel.username) : [];
  const userOffers = sel ? getOffers().filter((o) => o.buyerId === sel.username) : [];

  return (
    <TwoColumn
      list={
        <Card>
          <CardHeader title="Daftar Pengguna" subtitle={`${users.length} akun terdaftar.`}>
            <SearchInput value={q} onChange={setQ} placeholder="Cari nama / email ..." />
            <SelectFilter value={role} onChange={setRole} placeholder="Role" options={["admin", "user"]} />
            <SelectFilter value={status} onChange={setStatus} placeholder="Status" options={["Aktif", "Nonaktif"]} />
          </CardHeader>
          <Table columns={["Nama", "Email", "Role", "Status", "Bergabung"]} empty="Tidak ada pengguna yang sesuai.">
            {filtered.map((u) => (
              <Row key={u.username} selected={selected === u.username} onClick={() => setSelected(u.username)}>
                <Cell bold>
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-full bg-[#DCECE3] text-[#1F6044] text-[9px] font-extrabold flex items-center justify-center shrink-0">
                      {initials(u.fullName || u.username)}
                    </span>
                    <span>{u.fullName || u.username}</span>
                    {u.resetRequestedAt && <Badge color="amber">Minta reset</Badge>}
                  </div>
                </Cell>
                <Cell>{u.email}</Cell>
                <Cell><Badge>{u.role || "user"}</Badge></Cell>
                <Cell><Badge>{userStatus(u)}</Badge></Cell>
                <Cell>{u.createdAt ? fmtDate(u.createdAt, false) : "Akun bawaan"}</Cell>
              </Row>
            ))}
          </Table>
        </Card>
      }
      detail={
        <DetailPanel label="Detail Pengguna">
          {sel && (
            <>
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-full bg-[#DCECE3] text-[#1F6044] text-sm font-extrabold flex items-center justify-center shrink-0">
                  {initials(sel.fullName || sel.username)}
                </span>
                <div className="min-w-0">
                  <h3 className="text-[16px] font-bold text-[#1F2A24] truncate">{sel.fullName || sel.username}</h3>
                  <p className="text-[10px] text-[#66736C] truncate">@{sel.username}</p>
                </div>
              </div>
              <InfoList
                rows={[
                  ["Email", sel.email],
                  sel.resetRequestedAt && ["Permintaan reset", <Badge color="amber">{fmtDate(sel.resetRequestedAt)}</Badge>],
                  [
                    "Password",
                    <span className="inline-flex items-center gap-2">
                      <span className="font-mono">{showPassword ? sel.password || "-" : "••••••••"}</span>
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                        title={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                        className="w-6 h-6 rounded-md flex items-center justify-center text-[#56635B] hover:bg-[#EDF2EF] cursor-pointer"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                          <circle cx="12" cy="12" r="3" />
                          {showPassword && <path d="M3 3l18 18" />}
                        </svg>
                      </button>
                      {!isAdminAccount && (
                        <button
                          type="button"
                          onClick={() => openReset(sel)}
                          className="px-2 py-0.5 rounded-md text-[10px] font-bold text-[#2F7D5B] border border-[#DCE6DF] hover:bg-[#EDF2EF] cursor-pointer"
                        >
                          Atur ulang
                        </button>
                      )}
                    </span>,
                  ],
                  ["Role", <Badge>{sel.role || "user"}</Badge>],
                  ["Status", <Badge>{userStatus(sel)}</Badge>],
                  ["Bergabung", sel.createdAt ? fmtDate(sel.createdAt) : "Akun bawaan"],
                  ["Transaksi", `${userTx.length} transaksi`],
                  ["Penawaran harga", `${userOffers.length} penawaran`],
                ]}
              />
              {isAdminAccount ? (
                <p className="text-[10px] text-[#66736C]">Akun admin tidak bisa dinonaktifkan atau dihapus.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button variant={userStatus(sel) === "Aktif" ? "danger" : "approve"} onClick={() => setConfirm({ type: "status", user: sel })}>
                    {userStatus(sel) === "Aktif" ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                  <Button variant="danger" onClick={() => setConfirm({ type: "delete", user: sel })}>
                    Hapus Akun
                  </Button>
                </div>
              )}
            </>
          )}
          <ConfirmModal open={!!confirm} {...confirmText()} onCancel={() => setConfirm(null)} onConfirm={runConfirm} />
          <Modal
            open={!!resetFor}
            title="Atur Ulang Password"
            subtitle={resetFor ? `${resetFor.fullName || resetFor.username} (@${resetFor.username})` : ""}
            onClose={() => setResetFor(null)}
          >
            <form onSubmit={submitReset} className="space-y-3">
              <Field label="Password baru" required>
                <input
                  type="text"
                  autoFocus
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setResetError("");
                  }}
                  placeholder="Minimal 8 karakter"
                  className={inputCls}
                />
              </Field>
              <p className="text-[10px] text-[#66736C]">Berikan password ini ke pemilik akun. Password lama tidak bisa dipakai lagi.</p>
              {resetError && <p className="text-[11px] font-semibold text-red-600">{resetError}</p>}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setResetFor(null)}>Batal</Button>
                <Button variant="primary" type="submit" disabled={resetting}>
                  {resetting ? "Menyimpan..." : "Simpan Password"}
                </Button>
              </div>
            </form>
          </Modal>
        </DetailPanel>
      }
    />
  );
}
