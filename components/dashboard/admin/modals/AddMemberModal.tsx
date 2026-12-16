import React, { useMemo } from "react";
import { X, Loader2, ChevronDown } from "lucide-react";
import { UnitModel } from "@/types/complaint";
import SearchableSelect, { SearchableSelectOption } from "@/components/ui/searchable-select";

interface AddMemberModalProps {
  isOpen: boolean;
  memberIsPic: boolean;
  selectedUnitForMember: string;
  newMemberEmail: string;
  units: UnitModel[];
  allDbUsers: any[];
  isSubmitting: boolean;
  onChangeUnit: (unitId: string) => void;
  onChangeEmail: (email: string) => void;
  onChangeIsPic: (isPic: boolean) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function AddMemberModal({
  isOpen,
  memberIsPic,
  selectedUnitForMember,
  newMemberEmail,
  units,
  allDbUsers,
  isSubmitting,
  onChangeUnit,
  onChangeEmail,
  onChangeIsPic,
  onClose,
  onSubmit,
}: AddMemberModalProps) {
  const selectedUnitObj = units.find((u) => u.id === selectedUnitForMember);
  const isIsoUnitSelected = Boolean(selectedUnitObj?.name?.toLowerCase().includes("iso"));

  const userOptions: SearchableSelectOption[] = useMemo(() => {
    return (allDbUsers || [])
      .filter((u) => {
        if (u.userType === "SISWA" || u.userType === "ORANGTUA") return false;
        if (isIsoUnitSelected) {
          return u.role === "SUPER_PIC" || u.userType === "GURU" || u.userType === "KARYAWAN";
        }
        return true;
      })
      .map((u) => {
        const unitMembership = u.unitMemberships?.find(
          (m: any) => m.unitId === selectedUnitForMember
        );
        const isAlreadyInUnit = Boolean(unitMembership);
        const isAlreadyPicInUnit = Boolean(
          unitMembership && (unitMembership.isPic ?? unitMembership.isPIC)
        );
        const isDisabled = isAlreadyInUnit && (!memberIsPic || isAlreadyPicInUnit);

        let badge = u.userType || u.role;
        let badgeColor = "bg-slate-100 text-slate-600";
        if (u.userType === "GURU") {
          badgeColor = "bg-emerald-50 text-emerald-700 border border-emerald-200/50";
        } else if (u.userType === "KARYAWAN") {
          badgeColor = "bg-amber-50 text-amber-700 border border-amber-200/50";
        }

        return {
          value: u.email,
          label: u.name || u.email,
          subLabel: u.email,
          badge,
          badgeColor,
          disabled: isDisabled,
          disabledReason: isAlreadyPicInUnit
            ? "Sudah menjadi PIC di unit ini"
            : isDisabled
              ? "Sudah terdaftar di unit ini"
              : undefined,
        };
      });
  }, [allDbUsers, selectedUnitForMember, isIsoUnitSelected]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4 animate-in fade-in zoom-in-95 duration-150 overflow-visible">
        <div className="flex justify-between items-start">
          <h3 className="font-extrabold text-slate-800 text-sm uppercase tracking-wider">
            {memberIsPic ? "Tunjuk Penanggung Jawab (PIC)" : "Tambah Anggota Unit"}
          </h3>
          <button
            onClick={onClose}
            className="h-8 w-8 text-slate-400 hover:text-slate-655 hover:bg-slate-150 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
              Unit Kerja
            </label>
            <div className="relative">
              <select
                value={selectedUnitForMember}
                onChange={(e) => onChangeUnit(e.target.value)}
                aria-label="Unit Kerja"
                className="w-full h-10 appearance-none pl-4 pr-9 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100 bg-white cursor-pointer"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
              Pilih Pengguna
            </label>
            <SearchableSelect
              options={userOptions}
              value={newMemberEmail}
              onChange={onChangeEmail}
              placeholder="-- Cari & Pilih Pengguna --"
              searchPlaceholder="Ketik nama atau email pengguna..."
              emptyMessage="Pengguna tidak ditemukan"
              required
            />
          </div>

          <div className="flex items-center gap-2 pt-1.5">
            <input
              type="checkbox"
              id="modalIsPicCheck"
              checked={memberIsPic}
              onChange={(e) => onChangeIsPic(e.target.checked)}
              className="h-4 w-4 text-[#b61722] rounded border-slate-200 focus:ring-red-500"
            />
            <label
              htmlFor="modalIsPicCheck"
              className="text-xs font-bold text-slate-600 cursor-pointer select-none"
            >
              Jadikan PIC Setiap Unit
            </label>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-10 border border-slate-200 hover:bg-slate-50 text-slate-600 font-extrabold rounded-xl transition-all text-xs cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !newMemberEmail.trim()}
              className="flex-1 h-10 bg-[#b61722] hover:bg-red-650 disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold rounded-xl transition-all text-xs shadow-xs cursor-pointer active:scale-[0.98] flex items-center justify-center gap-1.5"
            >
              {isSubmitting && <Loader2 className="h-3 w-3 animate-spin" />}
              <span>{memberIsPic ? "Tunjuk PIC" : "Tambahkan"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
