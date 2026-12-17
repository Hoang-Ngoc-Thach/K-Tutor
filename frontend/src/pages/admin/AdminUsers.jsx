import React, { useEffect, useRef, useState } from "react";

import AdminSidebar from "../../layout/admin/AdminSidebar";

import UserSummaryCards from "../../components/admin/UserSummaryCards";
import UserDetailModal from "../../components/admin/UserDetailModal";
import UserActionModal from "../../components/admin/UserActionModal";

import {
  getGoalLabel,
  getUserErrorMessage,
  getUsersRequest,
  GOAL_LABELS,
  setUserLockedRequest,
} from "../../api/users";
import {
  createAdminNotificationRequest,
  getAdminNotificationsRequest,
  getNotificationErrorMessage,
} from "../../api/notifications";

import {
  Search,
  MoreVertical,
  Lock,
  Unlock,
  ChevronLeft,
  ChevronRight,
  Send,
} from "lucide-react";

const PAGE_SIZE = 10;
const NOTIFICATION_TEMPLATES = [
  { label: 'Nhắc hôm nay', title: 'Học một chút nhé!', body: 'Hôm nay mình cùng ôn vài từ tiếng Hàn nhé!' },
  { label: 'Nghỉ 2 ngày', title: 'Nhớ bạn quay lại học!', body: 'Đã 2 ngày bạn chưa vào học. Dành 10 phút ôn bài hôm nay nhé!' },
  { label: 'Nghỉ 3 ngày', title: 'Đừng để mất nhịp học', body: 'Bạn đã nghỉ học 3 ngày rồi. Một bài học ngắn sẽ giúp bạn bắt nhịp lại!' },
  { label: 'Nghỉ 7 ngày', title: 'K-Tutor vẫn chờ bạn', body: 'Đã một tuần rồi! Quay lại học một chút để tiếp tục hành trình tiếng Hàn nhé.' },
];

function StatusBadge({ locked }) {
  if (locked) {
    return (
      <span className="inline-flex items-center rounded-lg bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-700">
        Đã khóa
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
      Hoạt động
    </span>
  );
}

function GoalBadge({ goal }) {
  return (
    <span className="inline-flex items-center rounded-lg bg-gray-100 px-2 py-1 text-[11px] font-medium text-gray-700">
      {getGoalLabel(goal)}
    </span>
  );
}

function UserActionMenu({ user, isOpen, onToggle, onView, onLock, onUnlock, onNotify }) {
  const menuRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onToggle(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onToggle]);

  const handleMenuAction = (action) => {
    onToggle(null);

    if (action === "view") {
      onView(user);
      return;
    }

    if (action === "lock") {
      onLock(user);
      return;
    }

    if (action === "unlock") {
      onUnlock(user);
      return;
    }

    if (action === "notify") {
      onNotify(user);
    }
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => onToggle(isOpen ? null : user.id)}
        className={`rounded-lg p-2 transition ${
          isOpen
            ? "bg-gray-100 text-gray-700"
            : "text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        }`}
        title="Thao tác"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full z-30 mt-1 w-48 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg">
          <button
            type="button"
            onClick={() => handleMenuAction("view")}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-gray-700 transition hover:bg-gray-50"
          >
            Xem chi tiết
          </button>

          <button
            type="button"
            onClick={() => handleMenuAction("notify")}
            className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-emerald-700 transition hover:bg-emerald-50"
          >
            <Send className="h-3.5 w-3.5" />
            Gửi thông báo
          </button>

          {!user.locked ? (
            <button
              type="button"
              onClick={() => handleMenuAction("lock")}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-red-600 transition hover:bg-red-50"
            >
              <Lock className="h-3.5 w-3.5" />
              Khóa tài khoản
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleMenuAction("unlock")}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-emerald-700 transition hover:bg-emerald-50"
            >
              <Unlock className="h-3.5 w-3.5" />
              Mở khóa
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({
    current: 1,
    pageSize: PAGE_SIZE,
    total: 0,
  });
  const [summary, setSummary] = useState({ total: 0, active: 0, locked: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [goalFilter, setGoalFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [inactiveFilter, setInactiveFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedUserIds, setSelectedUserIds] = useState(() => new Set());

  const [selectedUser, setSelectedUser] = useState(null);
  const [actionUser, setActionUser] = useState(null);
  const [notificationRecipient, setNotificationRecipient] = useState(null);
  const [notificationUserIds, setNotificationUserIds] = useState(null);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [notificationTitle, setNotificationTitle] = useState("");
  const [notificationBody, setNotificationBody] = useState("");
  const [notificationChannels, setNotificationChannels] = useState(["in_app"]);
  const [sendingNotification, setSendingNotification] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [notificationSuccess, setNotificationSuccess] = useState("");
  const [notificationHistory, setNotificationHistory] = useState([]);
  const [notificationHistoryError, setNotificationHistoryError] = useState("");
  const [notificationHistoryLoading, setNotificationHistoryLoading] = useState(true);
  const [notificationReloadKey, setNotificationReloadKey] = useState(0);

  const [openMenuId, setOpenMenuId] = useState(null);

  // Tăng reloadKey để tải lại danh sách sau khi khóa / mở khóa.
  const [reloadKey, setReloadKey] = useState(0);
  const reloadUsers = () => setReloadKey((key) => key + 1);

  // Chờ người dùng ngừng gõ rồi mới gửi từ khóa lên backend.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(search.trim());
      setPage(1);
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    getUsersRequest({
      current: page,
      pageSize: PAGE_SIZE,
      search: searchTerm,
      goal: goalFilter === "all" ? undefined : goalFilter,
      locked: statusFilter === "all" ? undefined : statusFilter === "locked",
      minInactiveDays: inactiveFilter.startsWith("min:") ? Number(inactiveFilter.slice(4)) : undefined,
      exactInactiveDays: inactiveFilter.startsWith("exact:") ? Number(inactiveFilter.slice(6)) : undefined,
      neverLoggedIn: inactiveFilter === "never" ? true : undefined,
    })
      .then((data) => {
        if (cancelled) return;

        // Trang hiện tại không còn dữ liệu (vừa khóa người cuối cùng của bộ lọc).
        if (data.items.length === 0 && page > 1) {
          setPage(page - 1);
          return;
        }

        setUsers(data.items);
        setMeta(data.meta);
        setSummary(data.summary);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(getUserErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, searchTerm, goalFilter, statusFilter, inactiveFilter, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    getAdminNotificationsRequest()
      .then((items) => { if (!cancelled) { setNotificationHistory(items); setNotificationHistoryError(""); } })
      .catch((err) => { if (!cancelled) setNotificationHistoryError(getNotificationErrorMessage(err)); })
      .finally(() => { if (!cancelled) setNotificationHistoryLoading(false); });
    return () => { cancelled = true; };
  }, [notificationReloadKey]);

  const totalPages = Math.max(1, Math.ceil(meta.total / meta.pageSize));

  const handleViewUser = (user) => {
    setOpenMenuId(null);
    setSelectedUser(user);
  };

  const handleLockUser = (user) => {
    setOpenMenuId(null);
    setActionUser(user);
  };

  const handleUnlockUser = (user) => {
    setOpenMenuId(null);
    setActionUser(user);
  };

  const openNotificationComposer = (user = null, userIds = null) => {
    setNotificationRecipient(user);
    setNotificationUserIds(userIds);
    setNotificationTitle("");
    setNotificationBody("");
    setNotificationChannels(["in_app"]);
    setNotificationError("");
    setNotificationSuccess("");
    setNotificationModalOpen(true);
  };

  const handleSendNotification = async (event) => {
    event.preventDefault();
    if (sendingNotification) return;
    setSendingNotification(true);
    setNotificationError("");
    setNotificationSuccess("");
    try {
      const result = await createAdminNotificationRequest({
        title: notificationTitle.trim(),
        body: notificationBody.trim(),
        channels: notificationChannels,
        ...(notificationRecipient ? { userId: notificationRecipient.id } : {}),
        ...(!notificationRecipient && notificationUserIds?.length === 1 ? { userId: notificationUserIds[0] } : {}),
        ...(!notificationRecipient && notificationUserIds?.length > 1 ? { userIds: notificationUserIds } : {}),
      });
      setNotificationSuccess(`Đã lưu hộp thư cho ${result.sentInApp} học viên; gửi email thành công ${result.sentEmail}, lỗi ${result.failedEmail}.`);
      setNotificationReloadKey((key) => key + 1);
      if (notificationUserIds?.length) setSelectedUserIds(new Set());
      setNotificationTitle("");
      setNotificationBody("");
    } catch (err) {
      setNotificationError(getNotificationErrorMessage(err));
    } finally {
      setSendingNotification(false);
    }
  };

  const toggleUserSelection = (userId) => {
    setSelectedUserIds((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const allVisibleSelected = users.length > 0 && users.every((user) => selectedUserIds.has(user.id));
  const toggleVisibleUsers = () => {
    setSelectedUserIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) users.forEach((user) => next.delete(user.id));
      else users.forEach((user) => next.add(user.id));
      return next;
    });
  };

  const handleConfirmAction = async () => {
    const user = actionUser;

    if (!user) {
      return;
    }

    // Đóng modal ngay để tránh bấm xác nhận hai lần.
    setActionUser(null);

    try {
      await setUserLockedRequest(user.id, !user.locked);
      reloadUsers();
    } catch (err) {
      setError(getUserErrorMessage(err));
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-50/60">
      <AdminSidebar />

      <main className="flex-1 overflow-y-auto p-8">
        {/* Header */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-gray-900">Người dùng</h1>
            <p className="mt-1 text-xs text-gray-500">Quản lý tài khoản của học viên.</p>
          </div>
          <button type="button" onClick={() => openNotificationComposer()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700">
            <Send className="h-4 w-4" /> Gửi thông báo chung
          </button>
        </div>

        {/* Summary Cards */}
        <UserSummaryCards
          totalUsers={summary.total}
          activeUsers={summary.active}
          lockedUsers={summary.locked}
        />

        {error && (
          <p className="mb-4 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-600">
            {error}
          </p>
        )}

        <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div><h2 className="text-sm font-bold text-gray-900">Lịch sử thông báo gần đây</h2><p className="mt-1 text-[11px] text-gray-500">Theo dõi trạng thái đọc và phản hồi của học viên.</p></div>
            <button type="button" onClick={() => setNotificationReloadKey((key) => key + 1)} className="rounded-lg border border-gray-200 px-3 py-2 text-[11px] font-semibold text-gray-600 hover:bg-gray-50">Tải lại</button>
          </div>
          {notificationHistoryError && <p className="mb-3 text-xs text-red-600">{notificationHistoryError}</p>}
          {notificationHistoryLoading ? <p className="py-5 text-center text-xs text-gray-400">Đang tải lịch sử...</p> : notificationHistory.length === 0 ? <p className="py-5 text-center text-xs text-gray-400">Chưa có thông báo nào được gửi.</p> : (
            <div className="max-h-80 overflow-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead className="sticky top-0 bg-gray-50"><tr className="text-[10px] uppercase tracking-wide text-gray-500"><th className="px-3 py-2">Học viên</th><th className="px-3 py-2">Thông báo</th><th className="px-3 py-2">Trạng thái</th><th className="px-3 py-2">Phản hồi</th><th className="px-3 py-2">Thời gian</th></tr></thead>
                <tbody>{notificationHistory.slice(0, 100).map((item) => <tr key={item.id} className="border-t border-gray-100 text-xs"><td className="px-3 py-2 text-gray-700">{item.user?.email}</td><td className="max-w-[330px] px-3 py-2"><p className="font-semibold text-gray-800">{item.title}</p><p className="mt-0.5 truncate text-gray-500">{item.body}</p></td><td className="px-3 py-2"><span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${item.isRead ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{item.isRead ? "Đã đọc" : "Chưa đọc"}</span></td><td className="px-3 py-2 text-base">{item.reaction || "—"}</td><td className="whitespace-nowrap px-3 py-2 text-gray-500">{formatDateTime(item.createdAt)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>

        {/* Search & Filters */}
        <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Tìm theo email..."
                className="w-full rounded-xl border border-gray-200 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <select
              value={goalFilter}
              onChange={(event) => {
                setGoalFilter(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-emerald-500 lg:w-48"
            >
              <option value="all">Tất cả mục tiêu</option>

              {Object.entries(GOAL_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-emerald-500 lg:w-44"
            >
              <option value="all">Tất cả trạng thái</option>

              <option value="active">Hoạt động</option>

              <option value="locked">Đã khóa</option>
            </select>

            <select
              value={inactiveFilter}
              onChange={(event) => { setInactiveFilter(event.target.value); setPage(1); }}
              aria-label="Lọc theo số ngày chưa đăng nhập"
              className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-emerald-500 lg:w-56"
            >
              <option value="all">Tất cả lần đăng nhập</option>
              <option value="exact:0">Đăng nhập hôm nay</option>
              <option value="exact:2">Đăng nhập 2 ngày trước</option>
              <option value="min:2">Từ 2 ngày trước trở lên</option>
              <option value="min:3">Từ 3 ngày trước trở lên</option>
              <option value="min:7">Từ 7 ngày trước trở lên</option>
              <option value="never">Chưa đăng nhập</option>
            </select>
          </div>
          {selectedUserIds.size > 0 && <button type="button" onClick={() => openNotificationComposer(null, Array.from(selectedUserIds))} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"><Send className="h-4 w-4" />Gửi thông báo cho {selectedUserIds.size} học viên đã chọn</button>}
        </section>

        {/* User Table */}
        <section className="overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/80">
                  <th className="px-4 py-3 text-center">
                    <input type="checkbox" aria-label="Chọn tất cả học viên đang hiển thị" checked={allVisibleSelected} onChange={toggleVisibleUsers} disabled={!users.length} className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" />
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Học viên
                  </th>

                  <th className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Mục tiêu
                  </th>

                  <th className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Trạng thái
                  </th>

                  <th className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Đăng nhập gần nhất
                  </th>

                  <th className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Ngày tham gia
                  </th>

                  <th className="px-5 py-3 text-right text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Thao tác
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading && (
                  <tr>
                    <td
                      colSpan="7"
                      className="px-5 py-16 text-center text-xs text-gray-400"
                    >
                      Đang tải...
                    </td>
                  </tr>
                )}

                {!loading && users.length === 0 && (
                  <tr>
                    <td colSpan="7" className="px-5 py-16 text-center">
                      <p className="text-sm font-semibold text-gray-700">
                        Không tìm thấy học viên
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Thử thay đổi từ khóa hoặc bộ lọc.
                      </p>
                    </td>
                  </tr>
                )}

                {users.map((user) => (
                  <tr
                    key={user.id}
                    className="border-b border-gray-100 last:border-b-0 hover:bg-gray-50/50"
                  >
                    <td className="px-4 py-4 text-center"><input type="checkbox" aria-label={`Chọn ${user.email}`} checked={selectedUserIds.has(user.id)} onChange={() => toggleUserSelection(user.id)} className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" /></td>
                    {/* User */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
                          {getInitials(user.email)}
                        </div>

                        <p className="text-sm font-semibold text-gray-900">
                          {user.email}
                        </p>
                      </div>
                    </td>

                    {/* Goal */}
                    <td className="px-5 py-4">
                      <GoalBadge goal={user.goal} />
                    </td>

                    {/* Status */}
                    <td className="px-5 py-4">
                      <StatusBadge locked={user.locked} />
                    </td>

                    <td className="px-5 py-4">
                      <span className={`block text-xs font-semibold ${user.daysSinceLogin === null ? "text-gray-400" : user.daysSinceLogin >= 7 ? "text-amber-700" : "text-gray-700"}`}>{getLoginAgeLabel(user.daysSinceLogin)}</span>
                      <span className="mt-1 block whitespace-nowrap text-[10px] text-gray-400">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "—"}</span>
                    </td>

                    {/* Joined */}
                    <td className="px-5 py-4">
                      <span className="text-xs text-gray-600">
                        {formatDate(user.createdAt)}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end">
                        <UserActionMenu
                          user={user}
                          isOpen={openMenuId === user.id}
                          onToggle={setOpenMenuId}
                          onView={handleViewUser}
                          onLock={handleLockUser}
                          onUnlock={handleUnlockUser}
                          onNotify={openNotificationComposer}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-4">
            <p className="text-xs text-gray-500">
              Hiển thị{" "}
              <span className="font-semibold text-gray-700">
                {users.length}
              </span>{" "}
              / {meta.total} học viên
            </p>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((current) => current - 1)}
                disabled={page <= 1}
                className="rounded-lg border border-gray-200 p-2 text-gray-500 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <span className="px-3 text-xs font-semibold text-gray-700">
                {page} / {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((current) => current + 1)}
                disabled={page >= totalPages}
                className="rounded-lg border border-gray-200 p-2 text-gray-500 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* User Detail Modal */}
      <UserDetailModal
        user={selectedUser}
        onClose={() => setSelectedUser(null)}
      />

      {/* Lock / Unlock Modal */}
      <UserActionModal
        user={actionUser}
        onClose={() => setActionUser(null)}
        onConfirm={handleConfirmAction}
      />

      {notificationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gray-900/40 p-4">
          <form onSubmit={handleSendNotification} className="my-8 w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 className="text-lg font-black text-gray-900">Soạn thông báo</h2><p className="mt-1 text-xs text-gray-500">Người nhận: <span className="font-bold text-emerald-700">{notificationRecipient?.email || (notificationUserIds?.length ? `${notificationUserIds.length} học viên đã chọn` : 'Tất cả học viên')}</span></p></div>
              <button type="button" onClick={() => setNotificationModalOpen(false)} className="rounded-lg px-2 py-1 text-xl text-gray-400 hover:bg-gray-100" aria-label="Đóng">×</button>
            </div>
            <p className="mb-2 text-[11px] font-bold text-gray-600">Mẫu câu gợi ý</p>
            <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {NOTIFICATION_TEMPLATES.map((template) => <button key={template.title} type="button" onClick={() => { setNotificationTitle(template.title); setNotificationBody(template.body); }} className="rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-left text-[11px] text-emerald-800 transition hover:bg-emerald-100"><span className="block font-bold">{template.label} · {template.title}</span><span className="mt-0.5 block text-emerald-700">{template.body}</span></button>)}
            </div>
            <label className="mb-1 block text-xs font-bold text-gray-700" htmlFor="notification-title">Tiêu đề</label>
            <input id="notification-title" value={notificationTitle} onChange={(event) => setNotificationTitle(event.target.value)} maxLength={120} required className="mb-4 w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" placeholder="Nhập tiêu đề ngắn gọn" />
            <label className="mb-1 block text-xs font-bold text-gray-700" htmlFor="notification-body">Nội dung</label>
            <textarea id="notification-body" value={notificationBody} onChange={(event) => setNotificationBody(event.target.value)} maxLength={500} required rows={4} className="w-full resize-y rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" placeholder="Nhập nội dung thông báo" />
            <div className="mt-1 text-right text-[10px] text-gray-400">{notificationBody.length}/500</div>
            <fieldset className="mt-4 space-y-2">
              <legend className="mb-2 text-xs font-bold text-gray-700">Kênh gửi</legend>
              {[{ value: "in_app", label: "Hộp thư trong ứng dụng" }, { value: "email", label: "Gửi Email" }].map((channel) => (
                <label key={channel.value} className="flex items-center gap-2 text-xs text-gray-700">
                  <input type="checkbox" checked={notificationChannels.includes(channel.value)} onChange={(event) => setNotificationChannels((current) => event.target.checked ? [...current, channel.value] : current.filter((value) => value !== channel.value))} />
                  {channel.label}
                </label>
              ))}
            </fieldset>
            {notificationError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{notificationError}</p>}
            {notificationSuccess && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{notificationSuccess}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setNotificationModalOpen(false)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-50">Đóng</button>
              <button type="submit" disabled={sendingNotification || !notificationTitle.trim() || !notificationBody.trim() || notificationChannels.length === 0} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"><Send className="h-3.5 w-3.5" />{sendingNotification ? 'Đang gửi...' : 'Gửi thông báo'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function getInitials(email) {
  return email.slice(0, 2).toUpperCase();
}

function formatDate(value) {
  return new Date(value).toLocaleDateString("vi-VN");
}

function formatDateTime(value) {
  return new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

function getLoginAgeLabel(daysSinceLogin) {
  if (daysSinceLogin === null || daysSinceLogin === undefined) return "Chưa đăng nhập";
  if (daysSinceLogin === 0) return "Hôm nay";
  if (daysSinceLogin === 1) return "Hôm qua";
  return `${daysSinceLogin} ngày trước`;
}
