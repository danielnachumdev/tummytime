import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { BabiesProvider } from './babies'
import { needsEmailConfirm } from './lib/registration'
import { FamilyOnboardingGate } from './components/FamilyOnboardingGate'
import { LoadingState } from './components/Feedback'
import { AuthPage } from './pages/AuthPage'
import { ConfirmEmailPage } from './pages/ConfirmEmailPage'
import { BabyAlbumPage } from './pages/album'
import { ActivitiesPage } from './pages/ActivitiesPage'
import { BabyMemoriesPage } from './pages/BabyMemoriesPage'
import { BabyDetailPage } from './pages/baby-detail'
import { BabyLogPage } from './pages/log'
import { BabyFirstsPage } from './pages/BabyFirstsPage'
import { BabyGrowthStoryPage } from './pages/BabyGrowthStoryPage'
import { BabyWeekSheetPage } from './pages/BabyWeekSheetPage'
import { BabyRoutinePage } from './pages/BabyRoutinePage'
import { BabyExercisesPage } from './pages/BabyExercisesPage'
import { BabyWrappedPage } from './pages/wrapped'
import { HomePage } from './pages/HomePage'
import { InvitePage } from './pages/InvitePage'
import { LandingPage } from './pages/LandingPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import { RequestAccessPage } from './pages/RequestAccessPage'
import { PumpPage } from './pages/PumpPage'
import { MusicPage } from './pages/music'
import { AdminAccessPage } from './pages/AdminAccessPage'
import { PublicAlbumSharePage } from './pages/PublicAlbumSharePage'
import { PublicCelebrationSharePage } from './pages/PublicCelebrationSharePage'
import { WaitlistPage } from './pages/WaitlistPage'
import { SettingsPage } from './pages/settings'
import { TokensPage } from './pages/TokensPage'

function SignedInApp() {
  const { user, loading } = useAuth()
  if (loading) {
    return <LoadingState fullscreen />
  }
  if (!user) return <Navigate to="/login" replace />
  if (needsEmailConfirm(user)) return <Navigate to="/confirm-email" replace />
  return (
    <BabiesProvider key={user.id}>
      <FamilyOnboardingGate />
    </BabiesProvider>
  )
}

function HomeRoute() {
  const { user, loading } = useAuth()
  if (loading) {
    return <LoadingState fullscreen />
  }
  if (!user) return <LandingPage />
  return <SignedInApp />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/request" element={<RequestAccessPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/invite/:token" element={<InvitePage />} />
      <Route path="/waitlist/:token" element={<WaitlistPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      <Route path="/share/album/:token" element={<PublicAlbumSharePage />} />
      <Route path="/share/celebration/:token" element={<PublicCelebrationSharePage />} />
      <Route path="/" element={<HomeRoute />}>
        <Route index element={<HomePage />} />
      </Route>
      <Route element={<SignedInApp />}>
        <Route path="/babies/:babyId" element={<BabyDetailPage />} />
        <Route path="/babies/:babyId/log" element={<BabyLogPage />} />
        <Route path="/babies/:babyId/week" element={<BabyWeekSheetPage />} />
        <Route path="/babies/:babyId/memories" element={<BabyMemoriesPage />} />
        <Route path="/babies/:babyId/album" element={<BabyAlbumPage />} />
        <Route path="/babies/:babyId/firsts" element={<BabyFirstsPage />} />
        <Route path="/babies/:babyId/growth-story" element={<BabyGrowthStoryPage />} />
        <Route path="/babies/:babyId/wrapped" element={<BabyWrappedPage />} />
        <Route path="/babies/:babyId/celebrate/:key" element={<BabyWrappedPage />} />
        <Route path="/babies/:babyId/routine" element={<BabyRoutinePage />} />
        <Route path="/babies/:babyId/exercises" element={<BabyExercisesPage />} />
        <Route path="/activities" element={<ActivitiesPage />} />
        <Route path="/music" element={<MusicPage />} />
        <Route path="/pump" element={<PumpPage />} />
        <Route path="/onboarding" element={null} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/admin" element={<AdminAccessPage />} />
        <Route path="/tokens" element={<TokensPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
