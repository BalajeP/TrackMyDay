import { useState } from 'react';
import { Link2, StickyNote } from 'lucide-react';
import Links from './Links';
import QuickNotes from './QuickNotes';

type Person = 'partner1' | 'partner2' | 'both';
type QuickSubTab = 'links' | 'notes';

interface Props {
  activePerson: Person;
  partner1Name?: string;
  partner2Name?: string;
  accessToken: string | null;
  isReadOnly?: boolean;
}

export default function Quick({
  activePerson,
  partner1Name,
  partner2Name,
  accessToken,
  isReadOnly = false,
}: Props) {
  const [subTab, setSubTab] = useState<QuickSubTab>('links');

  return (
    <div className="space-y-4">
      {/* Two Subheaders: 1. Links  2. Notes */}
      <div className="inline-flex p-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xs gap-1">
        <button
          type="button"
          onClick={() => setSubTab('links')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            subTab === 'links'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
          }`}
        >
          <Link2 className="w-4 h-4" />
          <span>Links</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('notes')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            subTab === 'notes'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
          }`}
        >
          <StickyNote className="w-4 h-4" />
          <span>Notes</span>
        </button>
      </div>

      {/* Active Sub-View */}
      {subTab === 'links' ? (
        <Links
          activePerson={activePerson}
          partner1Name={partner1Name}
          partner2Name={partner2Name}
          accessToken={accessToken}
          isReadOnly={isReadOnly}
        />
      ) : (
        <QuickNotes
          activePerson={activePerson}
          partner1Name={partner1Name}
          partner2Name={partner2Name}
          accessToken={accessToken}
          isReadOnly={isReadOnly}
        />
      )}
    </div>
  );
}
