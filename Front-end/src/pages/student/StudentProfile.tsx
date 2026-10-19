import DisclosureSection from "@/components/DisclosureSection";
import PaginatedContent from "@/components/PaginatedContent";
import { useEffect, useState } from "react";
import AddressFields from "@/components/AddressFields";
import { type AddressData } from "@/lib/locations";
import SearchSelect from "@/components/SearchSelect";
import { api } from "@/lib/api";
import { useFeatureData, featureError } from "@/hooks/useFeatureData";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import FeaturePanel from "@/components/FeaturePanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";


interface Profile { id: number; nome: string; email: string; cpf?: string; phone?: string; street?: string; number?: string; neighborhood?: string; cep?: string; institution?: string; city?: { name: string; state: string }; }
interface Request { id: number; kind: string; status: string; reviewNote?: string; targetCityId?: number; createdAt: string; }
const editable = [{ key: "nome", label: "Nome", required: true }, { key: "phone", label: "Telefone" }];
function ProfileAddress({ profile }: { profile: Profile }) {
  const toAddress = (): AddressData => ({ city: profile.city?.name ?? "", state: profile.city?.state ?? "", cep: profile.cep ?? "", street: profile.street ?? "", number: profile.number ?? "", neighborhood: profile.neighborhood ?? "" });
  const [address, setAddress] = useState(toAddress);
  useEffect(() => { setAddress(toAddress()); }, [profile.city?.name, profile.city?.state, profile.cep, profile.street, profile.number, profile.neighborhood]); // eslint-disable-line react-hooks/exhaustive-deps
  return <AddressFields value={address} onChange={setAddress} idPrefix="profile-" lockCity />;
}
export default function StudentProfile() {
  const profile = useFeatureData<Profile | null>("/students/me/profile", null); const requests = useFeatureData<Request[]>("/students/requests", []);
  const cities = useFeatureData<{ id: number; name: string; state: string }[]>("/students/transfer-cities", []);
  const [saving, setSaving] = useState(false); const { refreshUser } = useAuth(); const { toast } = useToast();
  const [transferCity, setTransferCity] = useState("");
  async function save(fn: () => Promise<unknown>, refresh = false) { setSaving(true); try { await fn(); await Promise.all([profile.reload(), requests.reload()]); if (refresh) await refreshUser(); toast({ title: refresh ? "Perfil atualizado" : "Solicitação enviada", description: refresh ? undefined : "Seus dados e viagens atuais permanecem até a aprovação." }); } catch (cause) { toast({ title: "Não foi possível salvar", description: featureError(cause), variant: "destructive" }); } finally { setSaving(false); } }
  return <FeaturePanel title="Dados pessoais" headingLevel={2} description="Atualize seus dados permitidos e acompanhe solicitações à administração." loading={profile.loading} error={profile.error || requests.error || cities.error} reload={() => { void profile.reload(); void requests.reload(); }}>
    {profile.data && <><p className="text-sm">{profile.data.email} · CPF: {profile.data.cpf ?? "Não informado"} · {profile.data.city?.name}/{profile.data.city?.state}</p>
      <DisclosureSection title="Editar dados e endereço"><form key={`${profile.data.id}-${profile.data.nome}-${profile.data.phone}`} onSubmit={(event) => { event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget)); delete form.city; delete form.state; if (!form.cep) delete form.cep; void save(() => api.patch("/students/me/profile", form), true); }} className=" grid sm:grid-cols-2 gap-3">{editable.map((field) => <div key={field.key}><Label htmlFor={`profile-${field.key}`}>{field.label}</Label><Input id={`profile-${field.key}`} name={field.key} defaultValue={String(profile.data?.[field.key as keyof Profile] ?? "")} required={field.required} maxLength={{ nome: 120, phone: 16, street: 180, number: 20, neighborhood: 120, cep: 9 }[field.key]} /></div>)}<div className="sm:col-span-2"><ProfileAddress profile={profile.data} /></div><Button disabled={saving} className="sm:col-span-2 sm:justify-self-start">Salvar dados</Button></form></DisclosureSection>
      <DisclosureSection title="Solicitar alteração de e-mail, CPF ou instituição"><form onSubmit={(event) => { event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); const proposedData = Object.fromEntries(Object.entries(data).filter(([, value]) => String(value).trim())); void save(() => api.post("/students/requests", { kind: "profile", proposedData })); }} className=" space-y-3"><p className="text-sm text-muted-foreground">Preencha somente o que deseja alterar. A administração analisará sem mudar seus dados atuais até a aprovação.</p>{[{ key: "email", label: "Novo e-mail", type: "email" }, { key: "cpf", label: "CPF correto", type: "text" }, { key: "institution", label: "Nova instituição", type: "text" }].map((field) => <div key={field.key}><Label htmlFor={`protected-${field.key}`}>{field.label}</Label><Input id={`protected-${field.key}`} name={field.key} type={field.type} maxLength={180} /></div>)}<Button disabled={saving || requests.data.some((item) => item.kind === "profile" && item.status === "pending")}>Solicitar análise</Button></form></DisclosureSection>
      <DisclosureSection title="Transferir para outro município"><form onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); void save(() => api.post("/students/requests", { kind: "transfer", targetCityId: Number(form.get("targetCityId")) })); }} className=" space-y-3"><p className="text-sm text-muted-foreground">As viagens atuais continuam até a aprovação do destino. Após aprovar, o histórico será mantido e a grade futura anterior será retirada; entre novamente para montar a nova grade.</p><SearchSelect id="transfer-city" name="targetCityId" label="Município de destino" value={transferCity} onChange={setTransferCity} required options={cities.data.filter((city) => city.name !== profile.data?.city?.name || city.state !== profile.data?.city?.state).map((city) => ({ value: String(city.id), label: city.name + " / " + city.state }))} /><Button disabled={saving || requests.data.some((item) => item.kind === "transfer" && item.status === "pending")}>Solicitar transferência</Button></form></DisclosureSection>
    </>}
    <DisclosureSection title="Minhas solicitações"><section className=" space-y-3">{<PaginatedContent label="Minhas solicitações" pageSize={4}>{requests.data.map((item) => <div key={item.id} className="border-t pt-2 text-sm"><p>{item.kind === "profile" ? "Alteração cadastral" : "Transferência"} · {item.status === "pending" ? "Aguardando análise" : item.status === "approved" ? "Aprovada" : "Rejeitada"} · {new Date(item.createdAt).toLocaleDateString("pt-BR")}</p>{item.reviewNote && <p className="text-muted-foreground">{item.reviewNote}</p>}</div>)}</PaginatedContent>}</section></DisclosureSection>
  </FeaturePanel>;
}
