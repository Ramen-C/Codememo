import { listMaterials, listMemoryUnits } from "../api";
import type { BrowseCard, BrowseMaterial, CardState, ProjectSummary } from "../types";

export async function loadBrowseWorkspaceForProjects(
  projects: ProjectSummary[],
): Promise<{ materials: BrowseMaterial[]; cards: BrowseCard[] }> {
  const all = await Promise.all(
    projects.map(async (project) => {
      const [materials, units] = await Promise.all([
        listMaterials(project.id),
        listMemoryUnits(project.id),
      ]);
      const dueByMaterialId = new Map<number, { dueAt: string; cardState: CardState }>();
      for (const unit of units) {
        if (unit.materialId === null) {
          continue;
        }
        const existing = dueByMaterialId.get(unit.materialId);
        if (!existing || new Date(unit.dueAt).getTime() < new Date(existing.dueAt).getTime()) {
          dueByMaterialId.set(unit.materialId, {
            dueAt: unit.dueAt,
            cardState: unit.cardState,
          });
        }
      }
      const browseMaterials = materials.map((material) => ({
        ...material,
        projectName: project.name,
        dueAt: dueByMaterialId.get(material.id)?.dueAt ?? null,
        cardState: dueByMaterialId.get(material.id)?.cardState ?? null,
      }));
      return {
        materials: browseMaterials,
        cards: units satisfies BrowseCard[],
      };
    }),
  );
  return {
    materials: all.flatMap((entry) => entry.materials),
    cards: all.flatMap((entry) => entry.cards),
  };
}

export function buildBrowseCardRows(cards: BrowseCard[]): BrowseCard[] {
  const sourceWeight = (source: string | null) => {
    switch (source) {
      case "custom":
        return 0;
      case "luogu":
        return 1;
      case "leetcode":
        return 2;
      default:
        return 3;
    }
  };

  return [...cards].sort((left, right) => {
    const projectCompare = left.projectName.localeCompare(right.projectName, "zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    if (projectCompare !== 0) {
      return projectCompare;
    }

    const sourceCompare =
      sourceWeight(left.materialProblemSource) - sourceWeight(right.materialProblemSource);
    if (sourceCompare !== 0) {
      return sourceCompare;
    }

    const leftKey = left.materialProblemDisplayId ?? left.materialProblemExternalId ?? left.title;
    const rightKey = right.materialProblemDisplayId ?? right.materialProblemExternalId ?? right.title;
    const problemCompare = leftKey.localeCompare(rightKey, "zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
    if (problemCompare !== 0) {
      return problemCompare;
    }

    return left.title.localeCompare(right.title, "zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
  });
}
