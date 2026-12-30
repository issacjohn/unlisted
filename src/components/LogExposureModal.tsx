import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Modal } from './Modal';
import { Spinner } from './ui';
import { api } from '../lib/api';
import { useApp } from '../state';

export function LogExposureModal({
  brokerId,
  onClose,
}: {
  brokerId: string | null;
  onClose: () => void;
}) {
  const { brokers, refresh, toast, openExposure } = useApp();
  const [selected, setSelected] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = brokerId !== null;

  useEffect(() => {
    if (open) {
      setSelected(brokerId || brokers[0]?.id || '');
      setUrl('');
      setNote('');
      setError(null);
      setBusy(false);
    }
  }, [open, brokerId, brokers]);

  const sortedBrokers = [...brokers].sort((a, b) => a.name.localeCompare(b.name));

  async function submit() {
    if (!selected) {
      setError('Choose the broker where you found the listing.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await api.logExposure({
        brokerId: selected,
        profileUrl: url.trim() || null,
        note: note.trim() || null,
        matchedFields: ['You confirmed this listing'],
        confidence: 100,
        source: 'manual',
      });
      await refresh();
      toast('Listing added to your exposure list.', 'success');
      onClose();
      openExposure(created.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} eyebrow="MANUAL ENTRY" title="Log a listing yourself">
      <p className="modal-lede">
        Found yourself on a site while browsing? Add it here and Unlisted will prepare a removal kit for it
        too.
      </p>
      <form
        className="form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="field">
          <span className="field-label">Broker</span>
          <select className="select" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {sortedBrokers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">
            Profile link <span className="field-optional">(optional)</span>
          </span>
          <input
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <span className="field-hint">Recommended — most opt-out forms ask for the listing URL.</span>
        </label>
        <label className="field">
          <span className="field-label">
            Note <span className="field-optional">(optional)</span>
          </span>
          <input
            className="input"
            type="text"
            placeholder="Anything you want to remember about this listing"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner size={15} /> : <ArrowUpRight size={15} />}
            Add listing & prepare removal
          </button>
        </div>
      </form>
    </Modal>
  );
}
