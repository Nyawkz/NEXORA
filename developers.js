import { onAuthStateChanged, GithubAuthProvider, linkWithRedirect, getRedirectResult } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { auth, db } from "./firebase-client.js";
import { GITHUB_API_BASE } from "./github-api-config.js";
const button=document.querySelector("#github-connect"),status=document.querySelector("#github-status"),projects=document.querySelector("#developer-projects");
const installButton=document.querySelector("#github-app-install"),repoStatus=document.querySelector("#github-repo-status"),repoList=document.querySelector("#github-repositories");
const t=value=>window.NexoraI18n?.t(value)??value;let activeUser=null,stopProjects=null;
function setStatus(message,kind=""){status.textContent=t(message);status.className="integration-status"+(kind?" "+kind:"");}
function identity(user){return user?.providerData?.find(p=>p.providerId==="github.com")||null;}
function renderGitHub(user){const linked=identity(user);if(linked){button.textContent=t("GitHub подключён");button.disabled=true;setStatus("Аккаунт GitHub привязан: "+(linked.displayName||linked.uid),"connected");}else if(user){button.textContent=t("Подключить GitHub");button.disabled=false;setStatus("GitHub пока не привязан к этому аккаунту.");}else{button.textContent=t("Сначала войди в NEXORA");button.disabled=true;setStatus("Войди в NEXORA, затем привяжи GitHub.","warning");}}
button.addEventListener("click",async()=>{if(!activeUser)return;button.disabled=true;setStatus("Переходим к безопасной авторизации GitHub…");try{const provider=new GithubAuthProvider();provider.addScope("read:user");provider.addScope("user:email");await linkWithRedirect(activeUser,provider);}catch(error){console.error("NEXORA GitHub linking failed:",error);const messages={"auth/provider-not-enabled":"GitHub OAuth не включён в Firebase Console.","auth/operation-not-allowed":"GitHub OAuth не включён в Firebase Console.","auth/credential-already-in-use":"Этот GitHub уже привязан к другому аккаунту NEXORA.","auth/provider-already-linked":"Этот GitHub уже привязан к аккаунту.","auth/unauthorized-domain":"Добавь nyawkz.github.io в Firebase → Authentication → Settings → Authorized domains.","auth/invalid-oauth-client-id":"Проверь Client ID GitHub OAuth в Firebase.","auth/network-request-failed":"Не удалось связаться с Firebase. Проверь сеть или VPN."};setStatus(messages[error.code]||("Ошибка GitHub ("+(error.code||"unknown")+"): "+(error.message||"Не удалось подключить GitHub.")),"error");button.disabled=Boolean(identity(activeUser));}});
getRedirectResult(auth).then(result=>{if(result?.user){activeUser=result.user;renderGitHub(activeUser);setStatus("GitHub успешно привязан к аккаунту NEXORA.","connected");}}).catch(error=>{console.error("NEXORA GitHub redirect result failed:",error);const code=error.code||"unknown";const detail=code==="auth/unauthorized-domain"?"Добавь nyawkz.github.io в Firebase Authorized domains.":code==="auth/credential-already-in-use"?"Этот GitHub уже привязан к другому аккаунту NEXORA.":code==="auth/provider-already-linked"?"GitHub уже привязан к этому аккаунту.":(error.message||"Проверь настройки GitHub OAuth в Firebase.");setStatus("GitHub OAuth: "+code+". "+detail,"error");});

function setRepoStatus(message,kind=""){repoStatus.textContent=t(message);repoStatus.className="integration-status"+(kind?" "+kind:"");}
async function bridgeRequest(path,options={}){
  if(!GITHUB_API_BASE) throw new Error("Сервер интеграции ещё не настроен. Сначала разверни Cloudflare Worker по инструкции workers/github-app/README.md.");
  if(!activeUser) throw new Error("Сначала войди в аккаунт NEXORA.");
  const token=await activeUser.getIdToken();
  const response=await fetch(GITHUB_API_BASE.replace(/\/$/,"")+path,{...options,headers:{...(options.headers||{}),Authorization:"Bearer "+token}});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok){const error=new Error(payload.error||"Ошибка GitHub integration API");error.status=response.status;throw error;}
  return payload;
}
function renderRepositories(items){
  repoList.replaceChildren();
  if(!items.length){setRepoStatus("GitHub App установлен, но доступных репозиториев не найдено.");return;}
  setRepoStatus("Подключено репозиториев: "+items.length,"connected");
  for(const item of items){
    const card=document.createElement("article");card.className="github-repository-card";
    const title=document.createElement("strong");title.textContent=item.fullName||item.name;
    const meta=document.createElement("small");meta.textContent=(item.private?"Private":"Public")+" · "+(item.defaultBranch||"default branch");
    const description=document.createElement("p");description.textContent=item.description||"";
    const link=document.createElement("a");link.href=item.htmlUrl;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Открыть на GitHub ↗";
    card.append(title,meta,description,link);repoList.append(card);
  }
}
async function loadRepositories(user){
  repoList.replaceChildren();
  installButton.disabled=!user||!GITHUB_API_BASE;
  if(!GITHUB_API_BASE){setRepoStatus("Worker ещё не развёрнут. См. workers/github-app/README.md.","warning");return;}
  if(!user){setRepoStatus("Войди в NEXORA, чтобы подключить репозитории.");return;}
  setRepoStatus("Проверяем установку GitHub App…");
  try{const data=await bridgeRequest("/github/repos");renderRepositories(data.repositories||[]);}
  catch(error){
    if(error.status===409){setRepoStatus("GitHub App ещё не установлен. Нажми «Установить GitHub App».","warning");return;}
    setRepoStatus(error.message||"Не удалось получить список репозиториев.","error");
  }
}
installButton.addEventListener("click",async()=>{
  if(!activeUser||!GITHUB_API_BASE)return;
  installButton.disabled=true;setRepoStatus("Создаём защищённую ссылку установки…");
  try{const data=await bridgeRequest("/github/install",{method:"POST"});if(!data.installUrl)throw new Error("Сервер не вернул ссылку установки.");window.location.assign(data.installUrl);}
  catch(error){setRepoStatus(error.message||"Не удалось начать установку GitHub App.","error");installButton.disabled=false;}
});
function renderProjects(snapshot){projects.replaceChildren();if(snapshot.empty){const box=document.createElement("div");box.className="workspace-state compact";const icon=document.createElement("div");icon.className="state-symbol";icon.textContent="◇";const h=document.createElement("h3");h.textContent=t("Проектов пока нет");const p=document.createElement("p");p.textContent=t("После настройки GitHub App здесь появятся подключённые репозитории и опубликованные игры.");box.append(icon,h,p);projects.append(box);return;}
for(const doc of snapshot.docs){const data=doc.data(),card=document.createElement("article");card.className="developer-project-card";const h=document.createElement("h3");h.textContent=typeof data.name==="string"?data.name:doc.id;const p=document.createElement("p");p.textContent=typeof data.description==="string"?data.description:t("Игровой проект NEXORA");card.append(h,p);projects.append(card);}}
onAuthStateChanged(auth,user=>{activeUser=user;renderGitHub(user);loadRepositories(user);if(stopProjects){stopProjects();stopProjects=null;}if(!user){projects.replaceChildren();const box=document.createElement("div");box.className="workspace-state compact";const h=document.createElement("h3");h.textContent=t("Требуется аккаунт NEXORA");const p=document.createElement("p");p.textContent=t("Войди в аккаунт, чтобы управлять своими игровыми проектами.");const a=document.createElement("a");a.className="state-action";a.href="../account/";a.textContent=t("Войти в аккаунт");box.append(h,p,a);projects.append(box);return;}
stopProjects=onSnapshot(collection(db,"users",user.uid,"developerProjects"),renderProjects,error=>{console.error("NEXORA developer projects sync failed:",error);projects.replaceChildren();const box=document.createElement("div");box.className="workspace-state compact";const h=document.createElement("h3");h.textContent=t("Хранилище проектов ещё не настроено");const p=document.createElement("p");p.textContent=t("Включи Cloud Firestore и примени правила безопасности из FIREBASE_GITHUB_SETUP.md.");box.append(h,p);projects.append(box);});});