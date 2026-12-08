import { useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  RRD_TIMEFRAMES,
  type ProxmoxNodeStatusDto,
  type RrdTimeframe,
  type VmSummaryDto,
} from 'shared';
import { apiFetch } from '../lib/api';

type StatsTimeframe = '15m' | '30m' | RrdTimeframe;

const TIMEFRAME_OPTIONS: Array<{ value: StatsTimeframe; label: string }> = [
  { value: '15m', label: '15 minutes' },
  { value: '30m', label: '30 minutes' },
  ...RRD_TIMEFRAMES.map((tf) => ({ value: tf, label: tf })),
];

function toApiTimeframe(tf: StatsTimeframe): RrdTimeframe {
  if (tf === '15m' || tf === '30m') return 'hour';
  return tf;
}

function getSliceMinutes(tf: StatsTimeframe): number | null {
  if (tf === '15m') return 15;
  if (tf === '30m') return 30;
  return null;
}

const CHART_COLORS = [
  '#2563EB',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
];

function vmKey(v: VmSummaryDto): string {
  return `${v.nodeId}:${v.vmType}:${v.vmid}`;
}

export function StatsPage() {
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedVmKeys, setSelectedVmKeys] = useState<string[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [timeframe, setTimeframe] = useState<StatsTimeframe>('hour');

  const apiTimeframe = toApiTimeframe(timeframe);
  const sliceMinutes = getSliceMinutes(timeframe);

  const { data: nodesData } = useQuery({
    queryKey: ['nodes'],
    queryFn: () => apiFetch<{ nodes: ProxmoxNodeStatusDto[] }>('/nodes'),
  });

  const { data: vmsData } = useQuery({
    queryKey: ['vms'],
    queryFn: () => apiFetch<{ vms: VmSummaryDto[] }>('/vms'),
  });

  const nodes = useMemo(
    () =>
      [...(nodesData?.nodes ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      ),
    [nodesData?.nodes]
  );

  const vms = useMemo(
    () =>
      [...(vmsData?.vms ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      ),
    [vmsData?.vms]
  );

  useEffect(() => {
    if (hasInitialized) return;
    if (nodes.length > 0) {
      setSelectedNodeIds([nodes[0]!.id]);
      setHasInitialized(true);
    } else if (vms.length > 0) {
      setSelectedVmKeys([vmKey(vms[0]!)]);
      setHasInitialized(true);
    }
  }, [hasInitialized, nodes, vms]);

  const selectedNodes = useMemo(
    () => nodes.filter((n) => selectedNodeIds.includes(n.id)),
    [nodes, selectedNodeIds]
  );

  const selectedVms = useMemo(
    () => vms.filter((v) => selectedVmKeys.includes(vmKey(v))),
    [vms, selectedVmKeys]
  );

  const nodeRrdQueries = useQueries({
    queries: selectedNodes.map((node) => ({
      queryKey: ['rrd', 'node', node.id, apiTimeframe],
      queryFn: () =>
        apiFetch<{ data: Array<Record<string, number>> }>(
          `/stats/node/${node.id}/rrd?timeframe=${apiTimeframe}`
        ),
    })),
  });

  const vmRrdQueries = useQueries({
    queries: selectedVms.map((v) => {
      const key = vmKey(v);
      return {
        queryKey: ['rrd', 'vm', key, apiTimeframe],
        queryFn: () =>
          apiFetch<{ data: Array<Record<string, number>> }>(
            `/stats/vm/${v.nodeId}/${v.vmType}/${v.vmid}/rrd?timeframe=${apiTimeframe}`
          ),
      };
    }),
  });

  const toggleNode = (id: string) => {
    setSelectedNodeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleVm = (key: string) => {
    setSelectedVmKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const mergedData = useMemo(() => {
    const byTime = new Map<number, Record<string, number | string>>();

    const addPoints = (
      seriesKey: string,
      pts: Array<Record<string, number>>
    ) => {
      for (const pt of pts) {
        const ts = pt.time ?? 0;
        if (!ts) continue;
        let row = byTime.get(ts);
        if (!row) {
          row = {
            ts,
            time: new Date(ts * 1000).toLocaleTimeString(),
          };
          byTime.set(ts, row);
        }
        row[`cpu_${seriesKey}`] = Number(((pt.cpu ?? 0) * 100).toFixed(2));
        row[`mem_${seriesKey}`] = Math.round(
          (pt.mem ?? pt.memused ?? 0) / (1024 * 1024)
        );
        row[`disk_${seriesKey}`] = Number(
          (((pt.diskread ?? 0) + (pt.diskwrite ?? 0)) / 1024).toFixed(2)
        );
        row[`net_${seriesKey}`] = Number(
          (((pt.netin ?? 0) + (pt.netout ?? 0)) / 1024).toFixed(2)
        );
      }
    };

    selectedNodes.forEach((node, idx) => {
      addPoints(`node_${node.id}`, nodeRrdQueries[idx]?.data?.data ?? []);
    });

    selectedVms.forEach((vm, idx) => {
      addPoints(`vm_${vmKey(vm)}`, vmRrdQueries[idx]?.data?.data ?? []);
    });

    const sorted = Array.from(byTime.values()).sort(
      (a, b) => Number(a.ts) - Number(b.ts)
    );

    if (sliceMinutes !== null && sorted.length > 0) {
      const maxTs = Number(sorted[sorted.length - 1]!.ts);
      const cutoff = maxTs - sliceMinutes * 60;
      return sorted.filter((row) => Number(row.ts) >= cutoff);
    }

    return sorted;
  }, [selectedNodes, selectedVms, nodeRrdQueries, vmRrdQueries, sliceMinutes]);

  const selectedSeries = useMemo(
    () => [
      ...selectedNodes.map((node) => ({
        key: `node_${node.id}`,
        name: `${node.name} (Node)`,
      })),
      ...selectedVms.map((vm) => ({
        key: `vm_${vmKey(vm)}`,
        name: `${vm.name} (${vm.vmid})`,
      })),
    ],
    [selectedNodes, selectedVms]
  );

  const charts: Array<{ title: string; prefix: string }> = [
    { title: 'CPU Usage (%)', prefix: 'cpu' },
    { title: 'Memory Usage (MB)', prefix: 'mem' },
    { title: 'Disk I/O (KB/s)', prefix: 'disk' },
    { title: 'Network I/O (KB/s)', prefix: 'net' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Resource Usage Statistics (RRD)</h1>
        <select
          value={timeframe}
          onChange={(e) => setTimeframe(e.target.value as StatsTimeframe)}
          className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm"
        >
          {TIMEFRAME_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-stretch">
        <div className="w-full lg:w-72 shrink-0 p-4 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B] space-y-5">
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Pilih Node ({selectedNodes.length} dipilih):
            </div>
            <div className="flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
              {nodes.map((node) => {
                const checked = selectedNodeIds.includes(node.id);
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => toggleNode(node.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      checked
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'border-[#E2E8F0] dark:border-[#27272A] text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <div className="truncate">{node.name}</div>
                    <div
                      className={`text-[11px] font-mono ${
                        checked ? 'text-blue-100' : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      {node.pveNodeName} • {node.host}
                    </div>
                  </button>
                );
              })}
              {nodes.length === 0 && (
                <span className="text-xs text-slate-500">Tidak ada node tersedia.</span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Pilih VM / Container ({selectedVms.length} dipilih):
            </div>
            <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1">
              {vms.map((v) => {
                const key = vmKey(v);
                const checked = selectedVmKeys.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleVm(key)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                      checked
                        ? 'bg-[#2563EB] text-white border-[#2563EB]'
                        : 'border-[#E2E8F0] dark:border-[#27272A] text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <div className="truncate">{v.name}</div>
                    <div
                      className={`text-[11px] font-mono ${
                        checked ? 'text-blue-100' : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      VMID {v.vmid} • {v.vmType.toUpperCase()}
                    </div>
                  </button>
                );
              })}
              {vms.length === 0 && (
                <span className="text-xs text-slate-500">Tidak ada VM tersedia.</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 w-full p-5 rounded-xl border border-[#E2E8F0] dark:border-[#27272A] bg-white dark:bg-[#18181B]">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {charts.map((chart) => (
              <div
                key={chart.prefix}
                className="p-4 rounded-lg border border-[#E2E8F0] dark:border-[#27272A] bg-slate-50/50 dark:bg-zinc-900/30"
              >
                <h2 className="text-sm font-medium mb-4">{chart.title}</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={mergedData}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: '9px' }} />
                      {selectedSeries.map((series, idx) => (
                        <Line
                          key={series.key}
                          type="monotone"
                          dataKey={`${chart.prefix}_${series.key}`}
                          name={series.name}
                          stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                          strokeWidth={2}
                          dot={false}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
