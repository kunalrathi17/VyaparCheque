import { Suspense, lazy } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { AuthPage } from './components/AuthPage';
import { useAuth } from './hooks/useAuth';

const loadAuthenticatedWorkspace = () => import('./components/AuthenticatedWorkspace');
const AuthenticatedWorkspace = lazy(loadAuthenticatedWorkspace);

export function App() {
  const {
    user,
    authLoading,
    passwordRecoveryMode,
    authUrlError,
    clearAuthUrlError,
    signInWithEmail,
    signUpWithEmail,
    resendConfirmationEmail,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    cancelPasswordRecovery,
    signOut,
  } = useAuth();

  if (authLoading) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-[#EDF1F7] px-4 text-[#4B5563]">
        <div className="flex size-10 items-center justify-center rounded-lg bg-[#264182] text-white">
          <FileSpreadsheet className="size-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-[#111827]">Checking session…</p>
      </main>
    );
  }

  if (passwordRecoveryMode) {
    return (
      <AuthPage
        key="recovery"
        initialMode="recovery"
        initialError={authUrlError}
        onClearInitialError={clearAuthUrlError}
        onPrefetchWorkspace={() => void loadAuthenticatedWorkspace()}
        onSignIn={signInWithEmail}
        onSignUp={signUpWithEmail}
        onResendConfirmation={resendConfirmationEmail}
        onSignInWithGoogle={signInWithGoogle}
        onSendPasswordReset={sendPasswordReset}
        onUpdatePassword={updatePassword}
        onCancelRecovery={cancelPasswordRecovery}
      />
    );
  }

  if (!user) {
    return (
      <AuthPage
        key="guest"
        initialMode="login"
        initialError={authUrlError}
        onClearInitialError={clearAuthUrlError}
        onPrefetchWorkspace={() => void loadAuthenticatedWorkspace()}
        onSignIn={signInWithEmail}
        onSignUp={signUpWithEmail}
        onResendConfirmation={resendConfirmationEmail}
        onSignInWithGoogle={signInWithGoogle}
        onSendPasswordReset={sendPasswordReset}
        onUpdatePassword={updatePassword}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh flex-col items-center justify-center bg-[#EDF1F7] px-4 text-[#4B5563]">
          <div className="flex size-10 items-center justify-center rounded-lg bg-[#264182] text-white">
            <FileSpreadsheet className="size-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-[#111827]">Loading VyaparCheque workspace…</p>
        </main>
      }
    >
      <AuthenticatedWorkspace key={user.id} user={user} onSignOut={signOut} />
    </Suspense>
  );
}

export default App;
