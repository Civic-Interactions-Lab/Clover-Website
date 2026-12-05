import { useMemo, useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import CustomSelect from "@/components/CustomSelect.tsx";
import { type User, UserMode, UserRole, UserStatus } from "@/types/user";
import UserAvatar from "@/components/UserAvatar";
import ModeBadge from "@/components/ModeBadge";
import RoleBadge from "@/components/RoleBadge";
import StatusBadge from "@/components/StatusBadge";
import BugBadge from "@/components/BugBadge";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type ColumnFiltersState,
} from "@tanstack/react-table";
import {
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 100;

interface UserRow {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  role: UserRole;
  status: UserStatus;
  pid: string | null;
  mode: UserMode | null;
  bug_percentage: number | null;
}

type FilterCol = "first_name" | "email" | "role" | "status" | "mode" | "pid";

const FILTER_OPTIONS: { value: FilterCol; label: string }[] = [
  { value: "first_name", label: "Name" },
  { value: "email", label: "Email" },
  { value: "role", label: "Role" },
  { value: "status", label: "Status" },
  { value: "mode", label: "Mode" },
  { value: "pid", label: "PID" },
];

type UserDataViewerProps =
  | { mode: "participant"; user: User }
  | {
      mode: "admin";
      users: User[];
      loading: boolean;
      error: string | null;
      onUserClick: (id: string) => void;
    };

const UserDataViewer = (props: UserDataViewerProps) => {
  const admin = props.mode === "admin" ? props : null;
  const isAdmin = admin !== null;
  const loading = admin?.loading ?? false;
  const error = admin?.error;
  const source = props.mode === "admin" ? props.users : props.user;
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [filterCol, setFilterCol] = useState<FilterCol | "">("");
  const [filterValue, setFilterValue] = useState("");
  const [pageIndex, setPageIndex] = useState(0);

  const users = useMemo<UserRow[]>(
    () =>
      (Array.isArray(source) ? source : [source]).map((row) => ({
        id: row.id,
        email: row.email,
        first_name: row.firstName,
        last_name: row.lastName,
        role: row.role,
        status: row.status,
        pid: row.pid ?? null,
        mode: row.settings?.mode ?? null,
        bug_percentage: row.settings?.bugPercentage ?? null,
      })),
    [source],
  );

  const columns = useMemo<ColumnDef<UserRow>[]>(
    () => [
      {
        accessorKey: "first_name",
        header: "User",
        filterFn: "includesString",
        cell: ({ row }) => {
          const u = row.original;
          return (
            <div className="flex items-center gap-3">
              <UserAvatar firstName={u.first_name ?? ""} size="md" />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">
                  {u.first_name} {u.last_name}
                </div>
                {isAdmin && (
                  <div className="text-sm text-muted-foreground truncate">
                    {u.email}
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "email",
        header: "Email",
        filterFn: "includesString",
        cell: () => null,
      },
      {
        accessorKey: "pid",
        header: "PID",
        filterFn: "includesString",
        cell: ({ getValue }) => {
          const val = getValue() as string | null;
          return val ? (
            <span className="font-mono text-sm">{val}</span>
          ) : (
            <span className="text-muted-foreground italic text-sm">—</span>
          );
        },
      },
      {
        accessorKey: "role",
        header: "Role",
        filterFn: "includesString",
        cell: ({ getValue }) => <RoleBadge role={getValue() as UserRole} />,
      },
      {
        accessorKey: "status",
        header: "Status",
        filterFn: "includesString",
        cell: ({ getValue }) => (
          <StatusBadge status={getValue() as UserStatus} />
        ),
      },
      {
        accessorKey: "mode",
        header: "Mode",
        filterFn: "includesString",
        cell: ({ getValue }) => <ModeBadge mode={getValue() as UserMode} />,
      },
      {
        accessorKey: "bug_percentage",
        header: "Bug %",
        filterFn: "includesString",
        cell: ({ getValue }) => (
          <BugBadge bugPercentage={(getValue() as number) ?? 0} />
        ),
      },
    ],
    [isAdmin],
  );

  const table = useReactTable({
    data: users,
    columns,
    state: {
      sorting,
      columnFilters,
      pagination: { pageIndex, pageSize: PAGE_SIZE },
      columnVisibility: {
        email: false,
        role: isAdmin,
        status: isAdmin,
        mode: isAdmin,
        bug_percentage: isAdmin,
      },
    },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      setSorting(next.slice(-1));
    },
    onColumnFiltersChange: (updater) => {
      setColumnFilters(updater);
      setPageIndex(0);
    },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function"
          ? updater({ pageIndex, pageSize: PAGE_SIZE })
          : updater;
      setPageIndex(next.pageIndex);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const sortedColId = sorting[0]?.id;

  const applyFilter = () => {
    if (!filterCol) return;
    setColumnFilters(
      filterValue ? [{ id: filterCol, value: filterValue }] : [],
    );
    setPageIndex(0);
  };

  const clearFilter = () => {
    setFilterCol("");
    setFilterValue("");
    setColumnFilters([]);
    setPageIndex(0);
  };

  const totalFiltered = table.getFilteredRowModel().rows.length;
  const from = totalFiltered === 0 ? 0 : pageIndex * PAGE_SIZE + 1;
  const to = Math.min((pageIndex + 1) * PAGE_SIZE, totalFiltered);

  if (error) {
    return <p className="text-sm text-destructive">Error: {error}</p>;
  }

  return (
    <section className={cn("space-y-4", isAdmin && "p-6")}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          {isAdmin ? "Insights About Users" : "Your Participant Details"}
        </h2>
      </div>

      {isAdmin && (
      <div className="flex items-center gap-2 flex-wrap">
        <CustomSelect<FilterCol>
          value={filterCol as FilterCol}
          onValueChange={(val) => {
            setFilterCol(val);
            setFilterValue("");
            setColumnFilters([]);
            setPageIndex(0);
          }}
          options={FILTER_OPTIONS}
          placeholder="Filter by column..."
          className="w-52"
        />
        <Input
          value={filterValue}
          onChange={(e) => setFilterValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && applyFilter()}
          placeholder="Enter value..."
          disabled={!filterCol}
          className="w-52 text-sm h-9"
        />
        <Button size="sm" onClick={applyFilter} disabled={!filterCol}>
          Apply
        </Button>
        {columnFilters.length > 0 && (
          <Button size="sm" variant="ghost" onClick={clearFilter}>
            Clear
          </Button>
        )}
        {columnFilters.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {totalFiltered} result{totalFiltered !== 1 ? "s" : ""}
          </span>
        )}
      </div>
      )}

      {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
      {!loading && users.length === 0 && (
        <p className="text-sm text-muted-foreground">No users found.</p>
      )}

      {!loading && users.length > 0 && (
        <>
          <div className="rounded-md border overflow-x-auto">
            <Table aria-label={isAdmin ? "Users" : "Your participant details"}>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {isAdmin && (
                      <TableHead className="w-10 text-xs uppercase tracking-wide text-muted-foreground select-none">
                        #
                      </TableHead>
                    )}
                    {headerGroup.headers.map((header) => {
                      const isSorted = header.column.id === sortedColId;
                      const isDesc = sorting[0]?.desc;
                      return (
                        <TableHead
                          key={header.id}
                          onClick={isAdmin ? header.column.getToggleSortingHandler() : undefined}
                          className={cn(
                            "whitespace-nowrap text-xs uppercase tracking-wide select-none",
                            isAdmin && "cursor-pointer",
                            isSorted && "bg-muted text-foreground",
                          )}
                        >
                          <div className="flex items-center gap-1">
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {isAdmin && (isSorted ? (
                              isDesc ? (
                                <ArrowDown className="w-3 h-3 shrink-0" />
                              ) : (
                                <ArrowUp className="w-3 h-3 shrink-0" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 shrink-0 opacity-30" />
                            ))}
                          </div>
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.map((row, i) => (
                  <TableRow
                    key={row.id}
                    onClick={admin ? () => admin.onUserClick(row.original.id) : undefined}
                    className={cn(isAdmin && "cursor-pointer hover:bg-muted/50 transition-colors")}
                  >
                    {isAdmin && (
                      <TableCell className="text-sm text-muted-foreground tabular-nums w-10">
                        {pageIndex * PAGE_SIZE + i + 1}
                      </TableCell>
                    )}
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          "text-sm",
                          cell.column.id === sortedColId && "bg-muted/40",
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {isAdmin && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {from}–{to} of {totalFiltered} users
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                disabled={pageIndex === 0}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="px-2 text-foreground font-medium">
                Page {pageIndex + 1} of {table.getPageCount()}
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPageIndex((p) => p + 1)}
                disabled={!table.getCanNextPage()}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
          )}
        </>
      )}
    </section>
  );
};

export default UserDataViewer;
