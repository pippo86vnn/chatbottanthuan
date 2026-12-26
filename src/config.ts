// =========================================================================
// SESSION ID — dùng để nối câu hỏi/đánh giá đúng người dùng, đúng phiên chat.
// =========================================================================
const SESSION_STORAGE_KEY = "tanthuan_chat_session_id";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getSessionId(): string {
  if (typeof window === "undefined" || !window.sessionStorage) {
    return generateUuid();
  }
  let sessionId = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!sessionId) {
    sessionId = generateUuid();
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
  }
  return sessionId;
}

/** Kiosk hết lượt một người: người sau là phiên chat mới. */
export function resetSession() {
  window.sessionStorage?.removeItem(SESSION_STORAGE_KEY);
}

// =========================================================================
// ĐÁNH GIÁ LIKE/DISLIKE
// Nhật ký chat được server ghi trong /api/chat và trả về logId kèm câu trả lời.
// =========================================================================
export type Danhgia = "Like" | "Dislike";

export async function submitRating(params: {
  logId: string | number;
  danhGia: Danhgia;
}): Promise<boolean> {
  try {
    const res = await fetch("/api/rate-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: getSessionId(),
        logId: params.logId,
        danhGia: params.danhGia,
      }),
    });

    if (!res.ok) {
      console.error("Lỗi khi đánh giá (API response):", await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("Error submitting rating:", e);
    return false;
  }
}
