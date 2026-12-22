import { Link } from 'react-router-dom';
import { AlertIcon, HomeIcon, PlusIcon } from '../components/ui/icons.js';
import { EmptyState } from '../components/ui/Primitives.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <div className="page-enter">
      <EmptyState
        icon={<AlertIcon size={24} />}
        title="404 — Page Not Found"
        description="The studio route you requested does not exist or may have moved."
        action={
          <>
            <Link to="/" className="btn btn-secondary">
              <HomeIcon size={15} />
              <span>Back Home</span>
            </Link>
            <Link to="/create" className="btn">
              <PlusIcon size={15} />
              <span>Create Game</span>
            </Link>
          </>
        }
      />
    </div>
  );
}
