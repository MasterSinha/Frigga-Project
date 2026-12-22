import { Layers, Plus } from 'lucide-react';
import { Button, EmptyState } from '../../components/ui';

export function WorkspaceEmptyState({ onCreateClick }) {
  return (
    <EmptyState
      icon={Layers}
      title="No workspaces yet"
      description="Create your first OrbitFlow workspace to organize projects, invite team members, and manage tasks."
      action={
        <Button onClick={onCreateClick}>
          <Plus className="h-4 w-4" />
          Create Workspace
        </Button>
      }
    />
  );
}
