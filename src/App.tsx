import { useActiveWorkspaceId } from './hooks';
import { ActiveWorkspaceProvider, LintProvider } from './providers';
import { WorkspaceLauncher } from './components/workspace';
import { StudioLayout } from './components/studio';
import { NotificationToast, ConnectionOverlay } from './components/common';
import { useError } from './hooks';

export default function App() {
  const activeWorkspaceId = useActiveWorkspaceId();
  const { errorMessage, setErrorMessage } = useError();

  if (!activeWorkspaceId) {
    return (
      <>
        <WorkspaceLauncher />
        <ConnectionOverlay />
        {errorMessage && (
          <NotificationToast
            message={errorMessage}
            onClear={() => { setErrorMessage(null); }}
          />
        )}
      </>
    );
  }

  return (
    <ActiveWorkspaceProvider key={activeWorkspaceId}>
      <LintProvider>
        <StudioLayout />
        <ConnectionOverlay />
        {errorMessage && (
          <NotificationToast
            message={errorMessage}
            onClear={() => { setErrorMessage(null); }}
          />
        )}
      </LintProvider>
    </ActiveWorkspaceProvider>
  );
}