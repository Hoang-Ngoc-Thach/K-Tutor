import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import HomePage from "./pages/user/HomePage";
import AuthPage from "./pages/auth/Authpage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";
import UnsubscribePage from "./pages/auth/UnsubscribePage";
import FlashcardPage from "./pages/user/FlashcardPage";
import GrammarPage from "./pages/user/GrammarPage";
import TopicListPage from "./pages/user/TopicListPage";
import VocabReviewPage from "./pages/user/VocabReviewPage";
import StreakReviewPage from "./pages/user/StreakReviewPage";
import TopikExamPage from "./pages/user/TopikExamPage";
import TopikPracticePage from "./pages/user/TopikPracticePage";
import PersonalFlashcardsPage from "./pages/user/PersonalFlashcardsPage";
import PersonalDeckPage from "./pages/user/PersonalDeckPage";
import AuthProvider from "./context/AuthProvider";
import UserLayout from "./layout/user/UserLayout";
import ProtectedRoute from "./components/auth/ProtectedRoute";

import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminContent from "./pages/admin/AdminContent";
import AdminTopics from "./pages/admin/AdminTopics";
import AdminLevels from "./pages/admin/AdminLevels";
import AdminTopik from "./pages/admin/AdminTopik";
import AdminTopikEditor from "./pages/admin/AdminTopikEditor";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Auth route */}
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/unsubscribe" element={<UnsubscribePage />} />

          {/* User routes: dùng chung sidebar + header tên trang */}
          <Route element={<UserLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/flashcard"
              element={<Navigate to="/topics" replace />}
            />
            <Route
              path="/flashcard/:topicId"
              element={
                <ProtectedRoute>
                  <FlashcardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/grammar/:topicId"
              element={
                <ProtectedRoute>
                  <GrammarPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/topics"
              element={
                <ProtectedRoute>
                  <TopicListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/review"
              element={
                <ProtectedRoute>
                  <VocabReviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/streak"
              element={
                <ProtectedRoute>
                  <StreakReviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/topik"
              element={
                <ProtectedRoute>
                  <TopikPracticePage />
                </ProtectedRoute>
              }
            />
            <Route path="/topik/writing" element={<Navigate to="/topik?tab=writing" replace />} />
            <Route path="/topik-practice" element={<Navigate to="/topik?tab=general" replace />} />
            <Route
              path="/topik/:examId"
              element={
                <ProtectedRoute>
                  <TopikExamPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-flashcards"
              element={
                <ProtectedRoute>
                  <PersonalFlashcardsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/my-flashcards/:deckId"
              element={
                <ProtectedRoute>
                  <PersonalDeckPage />
                </ProtectedRoute>
              }
            />
            {/* Đường dẫn cũ của trang "Học từ vựng" */}
            <Route path="/learn" element={<Navigate to="/review" replace />} />
          </Route>

          {/* Admin routes */}
          <Route
            path="/admin/levels"
            element={
              <ProtectedRoute role="admin">
                <AdminLevels />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/topics"
            element={
              <ProtectedRoute role="admin">
                <AdminTopics />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/topik/new"
            element={
              <ProtectedRoute role="admin">
                <AdminTopikEditor key="new" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/topik/:examId/edit"
            element={
              <ProtectedRoute role="admin">
                <AdminTopikEditor key="edit" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/topik"
            element={
              <ProtectedRoute role="admin">
                <AdminTopik />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/content"
            element={
              <ProtectedRoute role="admin">
                <AdminContent />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute role="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute role="admin">
                <AdminUsers />
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
