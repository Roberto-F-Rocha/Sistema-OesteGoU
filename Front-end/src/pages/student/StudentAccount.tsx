import { HandHeart, FileText, GraduationCap, KeyRound, UserRound } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import MyDocuments from "@/pages/documents/MyDocuments";
import StudentAccessibility from "./StudentAccessibility";
import StudentEnrollment from "./StudentEnrollment";
import StudentProfile from "./StudentProfile";
import ChangePassword from "@/pages/ChangePassword";

const sections = [
  { value: "dados", label: "Dados pessoais", icon: UserRound, content: <StudentProfile /> },
  { value: "documentos", label: "Documentos", icon: FileText, content: <MyDocuments embedded /> },
  { value: "acessibilidade", label: "Apoio no transporte", icon: HandHeart, content: <StudentAccessibility /> },
  { value: "matricula", label: "Matrícula", icon: GraduationCap, content: <StudentEnrollment /> },
  { value: "senha", label: "Alterar senha", icon: KeyRound, content: <ChangePassword embedded /> },
];

export default function StudentAccount() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("aba");
  const activeTab = sections.some((section) => section.value === requestedTab) ? requestedTab! : "dados";
  const [visited, setVisited] = useState(() => new Set([activeTab]));
  useEffect(() => { setVisited((current) => current.has(activeTab) ? current : new Set([...current, activeTab])); }, [activeTab]);

  function changeTab(value: string) {
    const next = new URLSearchParams(searchParams);
    if (value === "dados") next.delete("aba");
    else next.set("aba", value);
    setSearchParams(next);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-heading font-bold">Meu cadastro</h1>
        <p className="mt-1 text-sm text-muted-foreground">Escolha uma área para consultar ou atualizar seu cadastro.</p>
      </div>
      <Tabs value={activeTab} onValueChange={changeTab}>
        <TabsList aria-label="Áreas do meu cadastro" className="grid h-auto w-full grid-cols-2 gap-1 lg:grid-cols-5">
          {sections.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className={`min-w-0 whitespace-normal gap-2 px-2 py-2.5 text-xs sm:text-sm ${value === "senha" ? "col-span-2 lg:col-span-1" : ""}`}>
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {sections.map(({ value, content }) => (
          // Keep forms mounted so switching tabs does not discard unfinished edits.
          <TabsContent key={value} value={value} forceMount hidden={activeTab !== value} className="mt-6">
            {(activeTab === value || visited.has(value)) && content}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
