import { modeloCsv } from "@/domain/importacao";
import { exigirUsuario } from "@/server/auth";

export async function GET() {
  await exigirUsuario();
  return new Response(modeloCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="modelo-produtos-lunor-market.csv"',
    },
  });
}
