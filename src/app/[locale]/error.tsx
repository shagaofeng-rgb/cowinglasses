 "use client";
import {useParams} from "next/navigation";
import {isLocale} from "@/lib/i18n";
import {failureCopy} from "@/messages/experience";
import styles from "@/components/layout/storefront-design.module.css";
export default function Error({reset}:{error:Error & {digest?:string};reset:()=>void}){
 const {locale}=useParams<{locale:string}>();
 const [title,body,cta]=failureCopy[isLocale(locale)?locale:"en"];
 return <section className={styles.statusPage}><div role="alert"><h2>{title}</h2><p className="mx-auto mt-5 max-w-lg text-[#c2cbce]">{body}</p><button className="button-primary mt-7" onClick={reset}>{cta}</button></div></section>
}
