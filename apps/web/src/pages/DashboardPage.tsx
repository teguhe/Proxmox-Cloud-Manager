import { useQuery } from '@tanstack/react-query';
import { Activity, Cpu, HardDrive, Server } from 'lucide-react';
import type { ProxmoxNodeStatusDto, VmSummaryDto } from 'shared';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

export function DashboardPage() {
  const { user } = useAuth();
  const canViewNodes = user?.role !== 'operator';

  const { data: nodesData } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => apiFetch<{ nodes: ProxmoxNodeStatusDto[] }>('/nodes'),
    enabled: canViewNodes,
  });

  const { data: vmsData } = useQuery({
    queryKey: ['vms'],
    queryFn: () => apiFetch<{ vms: VmSummaryDto[] }>('/vms'),
  });

  const nodes = nodesData?.nodes ?? [];
  const vms = vmsData?.vms ?? [];
  const onlineNodes = nodes.filter((n) => n.status === 'online').length;
  const runningVms = vms.filter((v) => v.status === 'running').length;
  const allocatedCores = vms.reduce((acc, v) => acc + v.cpus, 0);
  const realCores = nodes.reduce((acc, n) => acc + (n.maxCpu ?? 0), 0);
  const allocatedRamGb = Math.round(
    vms.reduce((acc, v) => acc + v.maxmem, 0) / (1024 * 1024 * 1024)
  );
  const realRamGb = Math.round(
    nodes.reduce((acc, n) => acc + (n.memTotal ?? 0), 0) / (1024 * 1024 * 1024)
  );

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Dashboard Monitoring</h1>

      <div className="p-5 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">
              Selamat datang, {user?.displayName || user?.email || 'Admin'}!
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
              <span className="font-medium text-slate-800 dark:text-zinc-200">
                TP Cloud Manager
              </span>{' '}
              adalah platform manajemen terpusat untuk memantau dan mengelola node Proxmox VE,
              Virtual Machine (QEMU) &amp; Container (LXC), statistik resource RRD, akses operator,
              serta ekspor laporan sistem.
            </p>
          </div>
          {user?.role && (
            <span className="self-start sm:self-center inline-flex px-2.5 py-1 rounded-full text-xs font-medium uppercase bg-blue-50 text-[#2563EB] dark:bg-blue-950/50 dark:text-blue-400">
              {user.role.replace('_', ' ')}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canViewNodes && (
          <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 mb-2">
              <span>Proxmox Nodes</span>
              <Server className="w-4 h-4 text-[#2563EB]" />
            </div>
            <div className="text-2xl font-semibold font-mono">
              {onlineNodes} / {nodes.length}
            </div>
            <div className="text-xs text-emerald-500 mt-1">Online</div>
          </div>
        )}

        <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 mb-2">
            <span>Virtual Machines & LXC</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-semibold font-mono">
            {runningVms} / {vms.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Running</div>
        </div>

        <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 mb-2">
            <span>Total vCPU</span>
            <Cpu className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-semibold font-mono">
            {canViewNodes ? `${allocatedCores} / ${realCores}` : allocatedCores}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {canViewNodes ? 'Allocated / Real Cores' : 'Allocated Cores'}
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400 mb-2">
            <span>Total Memory</span>
            <HardDrive className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-semibold font-mono">
            {canViewNodes ? `${allocatedRamGb} / ${realRamGb} GB` : `${allocatedRamGb} GB`}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {canViewNodes ? 'Allocated / Real RAM' : 'Allocated RAM'}
          </div>
        </div>
      </div>

      {canViewNodes && (
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E8F0] dark:border-[#27272A] font-medium text-sm">
            Standalone Nodes Status
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-zinc-900/50 text-xs text-slate-500 dark:text-zinc-400">
                <tr>
                  <th className="text-left px-4 py-2.5">Name</th>
                  <th className="text-left px-4 py-2.5">Host</th>
                  <th className="text-left px-4 py-2.5">Status</th>
                  <th className="text-left px-4 py-2.5">Processor</th>
                  <th className="text-left px-4 py-2.5">Cores</th>
                  <th className="text-left px-4 py-2.5">CPU</th>
                  <th className="text-left px-4 py-2.5">Memory</th>
                  <th className="text-left px-4 py-2.5">Version</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#27272A]">
                {nodes.map((node) => (
                  <tr key={node.id}>
                    <td className="px-4 py-3 font-medium">{node.name}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {node.host}:{node.port}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                          node.status === 'online'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                        }`}
                      >
                        {node.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-zinc-300">
                      {node.cpuModel ?? '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {node.maxCpu !== undefined ? `${node.maxCpu} Cores` : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {node.cpuUsage !== undefined
                        ? `${(node.cpuUsage * 100).toFixed(1)}%`
                        : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {node.memTotal !== undefined
                        ? node.memUsed !== undefined
                          ? `${(node.memUsed / (1024 * 1024 * 1024)).toFixed(1)} / ${(node.memTotal / (1024 * 1024 * 1024)).toFixed(1)} GB`
                          : `${(node.memTotal / (1024 * 1024 * 1024)).toFixed(1)} GB`
                        : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {node.pveVersion ?? '-'}
                    </td>
                  </tr>
                ))}
                {nodes.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Belum ada node Proxmox terdaftar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
