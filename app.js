// ===== Firebase 초기화 =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.10.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  update,
  remove,
  onValue,
  query,
  orderByChild,
} from "https://www.gstatic.com/firebasejs/12.10.0/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyDNho3dyayx5-PR7UdMAsgmHTA0rttPuAI",
  authDomain: "noona-todo-backend-submit.firebaseapp.com",
  projectId: "noona-todo-backend-submit",
  storageBucket: "noona-todo-backend-submit.firebasestorage.app",
  messagingSenderId: "189488232226",
  appId: "1:189488232226:web:c633454abe6ac6be4c977b",
  databaseURL: "https://noona-todo-backend-submit-default-rtdb.firebaseio.com/",
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const todosRef = ref(db, "todos");

// ===== 상태 관리 =====
let todos = [];
let currentFilter = "all";
let editingId = null;

// ===== DOM 요소 =====
const todoInput = document.getElementById("todo-input");
const addBtn = document.getElementById("add-btn");
const todoList = document.getElementById("todo-list");
const emptyState = document.getElementById("empty-state");
const totalCount = document.getElementById("total-count");
const doneCount = document.getElementById("done-count");
const pendingCount = document.getElementById("pending-count");
const filterBtns = document.querySelectorAll(".filter-btn");
const footerActions = document.getElementById("footer-actions");
const clearCompletedBtn = document.getElementById("clear-completed-btn");
const modalOverlay = document.getElementById("modal-overlay");
const editInput = document.getElementById("edit-input");
const modalSaveBtn = document.getElementById("modal-save-btn");
const modalCancelBtn = document.getElementById("modal-cancel-btn");
const dateDisplay = document.getElementById("date-display");

// ===== 날짜 표시 =====
function setDateDisplay() {
  const now = new Date();
  const options = {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  };
  dateDisplay.textContent = now.toLocaleDateString("ko-KR", options);
}

// ===== 통계 업데이트 =====
function updateStats() {
  const total = todos.length;
  const done = todos.filter((t) => t.completed).length;
  const pending = total - done;

  totalCount.textContent = total;
  doneCount.textContent = done;
  pendingCount.textContent = pending;

  footerActions.style.display = done > 0 ? "flex" : "none";
}

// ===== 필터링된 할일 목록 =====
function getFilteredTodos() {
  switch (currentFilter) {
    case "pending":
      return todos.filter((t) => !t.completed);
    case "completed":
      return todos.filter((t) => t.completed);
    default:
      return todos;
  }
}

// ===== 할일 목록 렌더링 =====
function render() {
  const filtered = getFilteredTodos();

  const items = todoList.querySelectorAll(".todo-item");
  items.forEach((item) => item.remove());

  if (filtered.length === 0) {
    emptyState.style.display = "flex";
  } else {
    emptyState.style.display = "none";
    filtered.forEach((todo) => {
      const li = createTodoElement(todo);
      todoList.appendChild(li);
    });
  }

  updateStats();
}

// ===== 할일 DOM 요소 생성 =====
function createTodoElement(todo) {
  const li = document.createElement("li");
  li.className = `todo-item${todo.completed ? " completed" : ""}`;
  li.dataset.id = todo.id;

  li.innerHTML = `
    <div class="todo-checkbox" data-id="${todo.id}" title="완료 토글"></div>
    <span class="todo-text">${escapeHtml(todo.text)}</span>
    <div class="todo-actions">
      <button class="action-btn edit-btn" data-id="${todo.id}" title="수정">✏️</button>
      <button class="action-btn delete-btn" data-id="${todo.id}" title="삭제">🗑️</button>
    </div>
  `;

  li.querySelector(".todo-checkbox").addEventListener("click", () =>
    toggleTodo(todo.id, todo.completed)
  );
  li.querySelector(".edit-btn").addEventListener("click", () =>
    openEditModal(todo.id, todo.text)
  );
  li.querySelector(".delete-btn").addEventListener("click", () =>
    deleteTodo(todo.id, li)
  );

  return li;
}

// ===== XSS 방지 =====
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ===== 할일 추가 (Realtime Database) =====
async function addTodo() {
  const text = todoInput.value.trim();
  if (!text) {
    todoInput.focus();
    todoInput.classList.add("shake");
    setTimeout(() => todoInput.classList.remove("shake"), 400);
    return;
  }

  try {
    await push(todosRef, {
      text,
      completed: false,
      createdAt: Date.now(),
    });
    todoInput.value = "";
    todoInput.focus();
  } catch (error) {
    console.error("추가 실패:", error);
    alert("할일 추가에 실패했습니다.");
  }
}

// ===== 완료 토글 (Realtime Database) =====
async function toggleTodo(id, currentCompleted) {
  try {
    await update(ref(db, `todos/${id}`), {
      completed: !currentCompleted,
    });
  } catch (error) {
    console.error("토글 실패:", error);
  }
}

// ===== 할일 삭제 (Realtime Database) =====
async function deleteTodo(id, liElement) {
  if (liElement) {
    liElement.style.transition = "all 0.25s ease";
    liElement.style.opacity = "0";
    liElement.style.transform = "translateX(20px)";
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  try {
    await remove(ref(db, `todos/${id}`));
  } catch (error) {
    console.error("삭제 실패:", error);
  }
}

// ===== 수정 모달 열기 =====
function openEditModal(id, text) {
  editingId = id;
  editInput.value = text;
  modalOverlay.classList.add("active");

  setTimeout(() => {
    editInput.focus();
    editInput.select();
  }, 50);
}

// ===== 수정 모달 닫기 =====
function closeEditModal() {
  modalOverlay.classList.remove("active");
  editingId = null;
  editInput.value = "";
}

// ===== 할일 수정 저장 (Realtime Database) =====
async function saveTodo() {
  const text = editInput.value.trim();
  if (!text) {
    editInput.focus();
    return;
  }

  try {
    await update(ref(db, `todos/${editingId}`), {
      text,
      updatedAt: Date.now(),
    });
    closeEditModal();
  } catch (error) {
    console.error("수정 실패:", error);
    alert("할일 수정에 실패했습니다.");
  }
}

// ===== 완료된 항목 전체 삭제 (Realtime Database) =====
async function clearCompleted() {
  if (!confirm("완료된 항목을 모두 삭제할까요?")) return;

  try {
    const completedTodos = todos.filter((t) => t.completed);
    const deletePromises = completedTodos.map((t) =>
      remove(ref(db, `todos/${t.id}`))
    );
    await Promise.all(deletePromises);
  } catch (error) {
    console.error("일괄 삭제 실패:", error);
    alert("삭제에 실패했습니다.");
  }
}

// ===== Realtime Database 실시간 리스너 =====
function startRealtimeListener() {
  const sortedQuery = query(todosRef, orderByChild("createdAt"));

  onValue(
    sortedQuery,
    (snapshot) => {
      const data = snapshot.val();

      if (data) {
        // createdAt 기준 내림차순 정렬 (최신 순)
        todos = Object.entries(data)
          .map(([id, value]) => ({ id, ...value }))
          .sort((a, b) => b.createdAt - a.createdAt);
      } else {
        todos = [];
      }

      render();
    },
    (error) => {
      console.error("Realtime Database 연결 오류:", error);
    }
  );
}

// ===== 이벤트 리스너 =====

addBtn.addEventListener("click", addTodo);

todoInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addTodo();
});

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = btn.dataset.filter;
    render();
  });
});

clearCompletedBtn.addEventListener("click", clearCompleted);
modalSaveBtn.addEventListener("click", saveTodo);
modalCancelBtn.addEventListener("click", closeEditModal);

modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeEditModal();
});

editInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveTodo();
  if (e.key === "Escape") closeEditModal();
});

// ===== CSS 애니메이션 (shake) 동적 추가 =====
const style = document.createElement("style");
style.textContent = `
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20%       { transform: translateX(-8px); }
    40%       { transform: translateX(8px); }
    60%       { transform: translateX(-5px); }
    80%       { transform: translateX(5px); }
  }
  .shake { animation: shake 0.4s ease !important; border-color: #f44336 !important; }
`;
document.head.appendChild(style);

// ===== 초기 실행 =====
setDateDisplay();
startRealtimeListener();
