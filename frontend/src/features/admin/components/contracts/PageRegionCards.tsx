import { X } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { LABELS } from "@/constants/labels";
import { useContractTemplates } from "../../hooks/useAdminContracts";
import type { PageRegions } from "../../types";

const T = LABELS.contracts;

const REGIONS = {
  header: { title: T.HEADER_TITLE, kind: "HEADER", repeatKey: "repeat_header", repeatLabel: T.HEADER_REPEAT },
  footer: { title: T.FOOTER_TITLE, kind: "FOOTER", repeatKey: "repeat_footer", repeatLabel: T.FOOTER_REPEAT },
} as const;

interface PageRegionCardsProps {
  value: PageRegions;
  onChange: (changes: Partial<PageRegions>) => void;
}

function PageRegionCard({
  region,
  value,
  onChange,
}: PageRegionCardsProps & { region: keyof typeof REGIONS }) {
  const { title, kind, repeatKey, repeatLabel } = REGIONS[region];
  const { data: templates = [] } = useContractTemplates(kind);
  const selected = value[region];

  return (
    <section className="space-y-3 rounded-xl border border-surface-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-surface-900">{title}</h2>
      <div className="flex items-center gap-2">
        <SelectCommon
          label={title}
          hideLabel
          wrapperClassName="flex-1"
          options={[
            { value: "", label: T.REGION_NONE },
            ...templates.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          value={selected ?? ""}
          onChange={(event) => onChange({ [region]: event.target.value || null })}
        />
        {selected ? (
          <ButtonCommon
            variant="ghost"
            className="px-2"
            aria-label={T.REGION_CLEAR(title)}
            title={T.REGION_CLEAR(title)}
            onClick={() => onChange({ [region]: null })}
          >
            <X className="h-4 w-4" />
          </ButtonCommon>
        ) : null}
      </div>
      <CheckboxCommon
        label={T.REPEAT}
        aria-label={repeatLabel}
        disabled={!selected}
        checked={value[repeatKey]}
        onChange={(event) => onChange({ [repeatKey]: event.target.checked })}
      />
    </section>
  );
}

export function PageRegionCards(props: PageRegionCardsProps) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <PageRegionCard region="header" {...props} />
      <PageRegionCard region="footer" {...props} />
    </div>
  );
}
