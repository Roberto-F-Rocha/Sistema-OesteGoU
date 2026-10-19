import StepForm, { FormStep } from "@/components/StepForm";
import PublicLayout from "@/components/PublicLayout";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Bus, Camera, FileText, GraduationCap, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import AccessibilityFields, { type AccessibilityData } from "@/components/AccessibilityFields";
import AddressFields from "@/components/AddressFields";
import Autocomplete from "@/components/Autocomplete";

export type Role = "student" | "driver" | "admin";

interface RegisterProps {
  role: Role;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function Register({ role }: RegisterProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [institutionQuery, setInstitutionQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [institutions, setInstitutions] = useState<string[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  useEffect(() => {
    let active = true;
    api.get<{ institutions: string[] }>("/registration/options").then(({ data }) => { if (active) setInstitutions(data.institutions); }).catch(() => { if (active) setCatalogError(true); });
    return () => { active = false; };
  }, []);
  const [accessibility, setAccessibility] = useState<AccessibilityData>({ accessibilityCategories: [], accessibilityNeeds: "" });

  const [form, setForm] = useState({
    name: "",
    cpf: "",
    email: "",
    phone: "",
    birthDate: "",
    institution: "",
    cep: "",
    street: "",
    number: "",
    neighborhood: "",
    city: "",
    state: "",
    password: "",
  });

  const filteredInstitutions = useMemo(() => {
    const query = institutionQuery.trim().toLowerCase();
    if (!query) return institutions.slice(0, 8);
    return institutions
      .filter((name) => name.toLowerCase().includes(query))
      .slice(0, 8);
  }, [institutionQuery, institutions]);

  if (role !== "student") {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-card border border-border rounded-xl p-6 text-center space-y-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary">
            <Bus className="w-7 h-7 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-heading font-bold text-foreground">Cadastro indisponível</h1>
          <p className="text-sm text-muted-foreground">
            Contas administrativas e de motorista são criadas pelos responsáveis do sistema.
          </p>
          <Button onClick={() => navigate("/login")} className="w-full">Voltar para login</Button>
        </div>
      </div>
    );
  }

  const handlePhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast({ title: "Arquivo inválido", description: "A foto deve ser uma imagem JPG, PNG ou WEBP.", variant: "destructive" });
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast({ title: "Imagem muito grande", description: "O tamanho máximo é 5 MB.", variant: "destructive" });
      return;
    }

    setPhotoFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setPhotoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const removePhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    if (photoInputRef.current) photoInputRef.current.value = "";
  };

  const handleDocument = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const allowed = file.type === "application/pdf" || file.type.startsWith("image/");
    if (!allowed) {
      toast({ title: "Arquivo inválido", description: "Envie o comprovante em PDF ou imagem.", variant: "destructive" });
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast({ title: "Arquivo muito grande", description: "O tamanho máximo é 5 MB.", variant: "destructive" });
      return;
    }

    setDocFile(file);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!photoFile) {
      toast({ title: "Foto obrigatória", description: "Envie uma foto para concluir o cadastro.", variant: "destructive" });
      return;
    }

    if (!docFile) {
      toast({ title: "Comprovante obrigatório", description: "Envie seu comprovante de matrícula.", variant: "destructive" });
      return;
    }

    if (!form.institution) {
      toast({ title: "Instituição obrigatória", description: "Informe sua instituição de ensino.", variant: "destructive" });
      return;
    }

    if (!form.city || !form.state) {
      toast({ title: "Endereço incompleto", description: "Informe a cidade e a UF antes de continuar.", variant: "destructive" });
      return;
    }

    const payload = new FormData();
    payload.append("role", "student");
    payload.append("name", form.name);
    payload.append("cpf", form.cpf);
    payload.append("email", form.email);
    payload.append("phone", form.phone);
    payload.append("birthDate", form.birthDate);
    payload.append("institution", form.institution);
    payload.append("cep", form.cep);
    payload.append("street", form.street);
    payload.append("number", form.number);
    payload.append("neighborhood", form.neighborhood);
    payload.append("city", form.city);
    payload.append("state", form.state);
    payload.append("password", form.password);
    payload.append("accessibilityCategories", JSON.stringify(accessibility.accessibilityCategories));
    payload.append("accessibilityNeeds", accessibility.accessibilityNeeds);
    payload.append("photo", photoFile);
    payload.append("enrollmentProof", docFile);

    try {
      setSubmitting(true);
      await api.post("/auth/register", payload);
      toast({
        title: "Cadastro enviado",
        description: "Seus dados e documentos foram enviados. Aguarde a aprovação do administrador do município.",
      });
      navigate("/login");
    } catch (error: any) {
      const details = error?.response?.data?.details?.fieldErrors;
      const firstFieldError = details
        ? Object.values(details).flat().find(Boolean)
        : null;

      toast({
        title: "Erro ao cadastrar",
        description: (firstFieldError as string) || error?.response?.data?.error || "Não foi possível concluir o cadastro.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout wide>
      <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-3xl">
        <div className="mb-7 space-y-3"><p className="text-xs font-semibold uppercase tracking-widest text-primary">Primeiro acesso</p><h1 className="text-3xl font-semibold">Crie sua conta de aluno</h1><p className="text-sm leading-relaxed text-muted-foreground">Preencha as quatro etapas. Você pode voltar para revisar antes de enviar.</p><p className="text-xs text-muted-foreground">Os campos com * são obrigatórios.</p></div>
        

        <StepForm onSubmit={handleSubmit} busy={submitting} validateStep={(index) => index === 0 && !photoFile ? "Adicione sua foto antes de continuar." : index === 2 && !docFile ? "Envie o comprovante de matr\u00edcula antes de continuar." : null}>
<FormStep title="Seus dados"><div className="space-y-2">
            <Label>Foto <span className="text-destructive">*</span></Label>
            <div className="flex items-center gap-4">
              <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-dashed border-border bg-muted/30 flex items-center justify-center shrink-0">
                {photoPreview ? (
                  <>
                    <img src={photoPreview} alt="Pré-visualização" className="w-full h-full object-cover" />
                    <button type="button" onClick={removePhoto} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center" aria-label="Remover foto">
                      <X className="w-3 h-3" />
                    </button>
                  </>
                ) : <Camera className="w-8 h-8 text-muted-foreground" />}
              </div>
              <div className="flex-1">
                <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhoto} className="hidden" />
                <Button type="button" variant="outline" size="sm" onClick={() => photoInputRef.current?.click()} className="w-full">
                  <Upload className="w-4 h-4 mr-2" />
                  {photoFile ? "Alterar foto" : "Enviar foto"}
                </Button>
                <p className="text-xs text-muted-foreground mt-1">JPG, PNG ou WEBP, até 5 MB</p>
              </div>
            </div>
          </div>
<div className="space-y-2">
            <Label htmlFor="name">Nome completo <span className="text-destructive">*</span></Label>
            <Input autoComplete="name" id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={3} maxLength={120} />
          </div>
<div className="space-y-2">
            <Label htmlFor="cpf">CPF <span className="text-destructive">*</span></Label>
            <Input id="cpf" placeholder="000.000.000-00" value={form.cpf} onChange={(e) => setForm({ ...form, cpf: e.target.value })} required />
          </div>
<div className="space-y-2">
            <Label htmlFor="birthDate">Data de nascimento <span className="text-destructive">*</span></Label>
            <Input id="birthDate" type="date" value={form.birthDate} max={new Date().toISOString().split("T")[0]} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} required />
          </div>
<div className="space-y-2">
            <Label htmlFor="email">E-mail <span className="text-destructive">*</span></Label>
            <Input autoComplete="email" id="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
<div className="space-y-2">
            <Label htmlFor="phone">Telefone <span className="text-destructive">*</span></Label>
            <Input autoComplete="tel" inputMode="tel" id="phone" placeholder="(00) 00000-0000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          </div>
<div className="space-y-2">
            <Label htmlFor="password">Senha <span className="text-destructive">*</span></Label>
            <Input autoComplete="new-password" id="password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
          </div></FormStep>
<FormStep title="Endereço"><div className="sm:col-span-2"><AddressFields value={form} onChange={(address) => setForm((current) => ({ ...current, ...address }))} required disabled={submitting} /></div></FormStep>
<FormStep title="Estudos"><div className="sm:col-span-2"><Autocomplete id="institution" label="Instituição" value={institutionQuery} required
            options={filteredInstitutions.map((name) => ({ value: name, label: name }))}
            onChange={(institution) => { setInstitutionQuery(institution); setForm((current) => ({ ...current, institution })); }}
            onSelect={(option) => { setInstitutionQuery(option.value); setForm((current) => ({ ...current, institution: option.value })); }}
            hint={catalogError ? "Sugestões indisponíveis. Informe o nome completo da instituição." : "Digite para filtrar as instituições de ensino."} /></div>
<div className="space-y-2">
            <Label>Comprovante de matrícula <span className="text-destructive">*</span></Label>
            <input ref={docInputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleDocument} className="hidden" />
            <Button type="button" variant="outline" onClick={() => docInputRef.current?.click()} className="w-full justify-start">
              <FileText className="w-4 h-4 mr-2" />
              {docFile ? <span className="truncate">{docFile.name}</span> : "Enviar comprovante"}
            </Button>
            <p className="text-xs text-muted-foreground">PDF, JPG, PNG ou WEBP, até 5 MB</p>
          </div></FormStep>
<FormStep title="Apoio e envio"><div className="sm:col-span-2"><AccessibilityFields value={accessibility} onChange={setAccessibility} disabled={submitting} id="register-accessibility" /></div></FormStep>
</StepForm>
      </motion.div>
    </PublicLayout>
  );
}
