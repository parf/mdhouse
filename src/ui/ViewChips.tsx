import { VIEW_IDS, type RootViews, type ViewId } from './views';
import { IconView } from './icons';
import { PopMenu } from './PopMenu';

/**
 * On a page's title: one ▾ Views menu, its face the icon of each view holding the page. The menu ticks the page in or
 * out of each view; with `folder`, the page's folder too (a document's crumbs have no chips of their own).
 */
export function ViewChips({ item, folder, views, onToggle }: { item: string; folder?: string; views: RootViews; onToggle: (id: ViewId, item: string) => void }) {
  const holds = VIEW_IDS.filter((id) => views[id].includes(item));
  const entry = (id: ViewId, it: string, what: string) => (
    <button key={`${id}${it}`} type="button" role="menuitemcheckbox" aria-checked={views[id].includes(it)} onClick={() => onToggle(id, it)}>
      {what} in view {id.slice(1)}
    </button>
  );
  return (
    <span class="view-chips">
      <PopMenu
        label={holds.length ? `Views: in ${holds.join(', ')}` : 'Views'}
        title="Views — put this page in view 1 or 2"
        btnClass={`view-chip views-btn${holds.length ? ' on' : ''}`}
        settle={VIEW_IDS.map((id) => `${views[id].includes(item)}${folder ? views[id].includes(folder) : ''}`).join()}
        face={
          <>
            {holds.map((id) => (
              <IconView key={id} n={id.slice(1)} size={15} />
            ))}
            <span aria-hidden="true">▾</span>
          </>
        }
      >
        {VIEW_IDS.map((id) => entry(id, item, item.endsWith('/') ? 'This folder' : 'This page'))}
        {folder && VIEW_IDS.map((id) => entry(id, folder, `${folder.replace(/\/$/, '').split('/').pop()}/`))}
      </PopMenu>
    </span>
  );
}
