import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ProxmoxNodeStatusDto } from 'shared';
import { apiFetch } from '../lib/api';

function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null || Number.isNaN(bytes)) return '-';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[i]}`;
}

function formatUptime(seconds?: number): string {
  if (seconds === undefined || seconds === null || seconds < 0) return '-';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function NodesPage() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [pveNodeName, setPveNodeName] = useState('pve');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('8006');
  const [apiTokenId, setApiTokenId] = useState('');
  const [apiTokenSecret, setApiTokenSecret] = useState('');
  const [verifyTls, setVerifyTls] = useState(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const { data } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => apiFetch<{ nodes: ProxmoxNodeStatusDto[] }>('/nodes'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/nodes', {
        method: 'POST',
        body: JSON.stringify({
          name,
          pveNodeName,
          host,
          port: Number(port) || 8006,
          apiTokenId,
          apiTokenSecret,
          verifyTls,
        }),
      }),
    onSuccess: () => {
      setName('');
      setHost('');
      setApiTokenId('');
      setApiTokenSecret('');
      qc.invalidateQueries({ queryKey: ['nodes'] });
    },
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, newName }: { id: string; newName: string }) =>
      apiFetch(`/nodes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: newName }),
      }),
    onSuccess: () => {
      setEditingNodeId(null);
      setEditingName('');
      qc.invalidateQueries({ queryKey: ['nodes'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/nodes/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nodes'] }),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Proxmox Standalone Nodes</h1>

      <div className="p-5 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] space-y-4">
        <h2 className="text-sm font-medium">Tambah Node Baru</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
          <input
            placeholder="Label Node (e.g. Node-01)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent"
          />
          <input
            placeholder="PVE Node Name (e.g. pve)"
            value={pveNodeName}
            onChange={(e) => setPveNodeName(e.target.value)}
            className="px-3 py-2 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent"
          />
          <input
            placeholder="Host / IP"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            className="px-3 py-2 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent"
          />
          <input
            placeholder="Port (8006)"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            className="px-3 py-2 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent"
          />
          <input
            placeholder="API Token ID (root@pam!mgr)"
            value={apiTokenId}
            onChange={(e) => setApiTokenId(e.target.value)}
            className="px-3 py-2 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent"
          />
          <input
            type="password"
            placeholder="API Token Secret"
            value={apiTokenSecret}
            onChange={(e) => setApiTokenSecret(e.target.value)}
            className="px-3 py-2 rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent"
          />
        </div>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={verifyTls}
              onChange={(e) => setVerifyTls(e.target.checked)}
            />
            Verify TLS Certificate
          </label>
          <button
            onClick={() => createMutation.mutate()}
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium"
          >
            <Plus className="w-4 h-4" />
            {createMutation.isPending ? 'Testing & Saving...' : 'Add Node'}
          </button>
        </div>
        {createMutation.error && (
          <div className="text-xs text-red-500">
            {(createMutation.error as Error).message}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-zinc-900/50 text-xs text-slate-500 dark:text-zinc-400">
            <tr>
              <th className="text-left px-4 py-2.5">Name</th>
              <th className="text-left px-4 py-2.5">Host</th>
              <th className="text-left px-4 py-2.5">Status</th>
              <th className="text-left px-4 py-2.5">PVE Version</th>
              <th className="text-left px-4 py-2.5">CPU</th>
              <th className="text-left px-4 py-2.5">Memory</th>
              <th className="text-left px-4 py-2.5">Storage</th>
              <th className="text-left px-4 py-2.5">Uptime</th>
              <th className="text-right px-4 py-2.5">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
            {data?.nodes.map((n) => (
              <tr key={n.id}>
                <td className="px-4 py-3 font-medium">
                  {editingNodeId === n.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && editingName.trim()) {
                            renameMutation.mutate({ id: n.id, newName: editingName.trim() });
                          } else if (e.key === 'Escape') {
                            setEditingNodeId(null);
                          }
                        }}
                        autoFocus
                        className="px-2 py-1 text-sm rounded border border-[#E2E8F0] dark:border-[#27272A] bg-transparent w-40"
                      />
                      <button
                        onClick={() => {
                          if (editingName.trim()) {
                            renameMutation.mutate({ id: n.id, newName: editingName.trim() });
                          }
                        }}
                        disabled={renameMutation.isPending}
                        title="Simpan"
                        className="p-1 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingNodeId(null)}
                        title="Batal"
                        className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    n.name
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {n.host}:{n.port} ({n.pveNodeName})
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                      n.status === 'online'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                        : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                    }`}
                  >
                    {n.status}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-zinc-300">
                  {n.pveVersion ? `v${n.pveVersion}` : '-'}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-zinc-300">
                  {n.status === 'online' && n.maxCpu !== undefined ? (
                    <div>
                      <span>
                        {n.cpuUsage !== undefined ? `${(n.cpuUsage * 100).toFixed(1)}%` : '-'}{' '}
                        <span className="text-slate-400 dark:text-zinc-500">
                          ({n.maxCpu} {n.maxCpu === 1 ? 'Core' : 'Cores'})
                        </span>
                      </span>
                      {n.cpuModel && (
                        <div className="text-[11px] text-slate-400 dark:text-zinc-500 truncate max-w-[200px]" title={n.cpuModel}>
                          {n.cpuModel}
                        </div>
                      )}
                    </div>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-zinc-300">
                  {n.status === 'online' && n.memTotal !== undefined ? (
                    <span>
                      {formatBytes(n.memUsed)} / {formatBytes(n.memTotal)}
                      {n.memUsed !== undefined && n.memTotal > 0 && (
                        <span className="text-slate-400 dark:text-zinc-500 ml-1">
                          ({Math.round((n.memUsed / n.memTotal) * 100)}%)
                        </span>
                      )}
                    </span>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 dark:text-zinc-300">
                  {n.status === 'online' && n.diskTotal !== undefined ? (
                    <span>
                      {formatBytes(n.diskUsed)} / {formatBytes(n.diskTotal)}
                      {n.diskUsed !== undefined && n.diskTotal > 0 && (
                        <span className="text-slate-400 dark:text-zinc-500 ml-1">
                          ({Math.round((n.diskUsed / n.diskTotal) * 100)}%)
                        </span>
                      )}
                    </span>
                  ) : (
                    '-'
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-zinc-300">
                  {n.status === 'online' ? formatUptime(n.uptime) : '-'}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingNodeId(n.id);
                        setEditingName(n.name);
                      }}
                      title="Ubah Nama Node"
                      className="p-1.5 rounded text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteMutation.mutate(n.id)}
                      title="Hapus Node"
                      className="p-1.5 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
