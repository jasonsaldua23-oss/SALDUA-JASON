import type { Metadata } from "next";
import Link from "next/link";
import NotFoundCard from "@/components/layout/NotFoundCard";
import { Award, BadgeCheck, BriefcaseBusiness, Building2, CircleCheck, Circle, FolderKanban, GraduationCap, Link2, MapPin, MessageSquareText, School } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canMessage } from "@/lib/messaging-rules";
import UserAvatar from "@/components/UserAvatar";
import CopyLinkButton from "@/components/profile/CopyLinkButton";
import { AboutEditor, ImageEditor, IntroEditor, OrganizationEditor } from "@/components/profile/IntroEditors";
import { PreferencesEditor } from "@/components/profile/PreferencesEditor";
import ProfileSection from "@/components/profile/ProfileSection";
import { CertificationEditor, EducationEditor, ExperienceEditor, NoneYetButton, ProjectEditor } from "@/components/profile/ResumeEditors";
import { AddSkillEditor, SkillLevelEditor } from "@/components/profile/SkillEditors";
import PostCard from "@/components/feed/PostCard";
import ReportButton from "@/components/feed/ReportButton";
import ConnectButton from "@/components/network/ConnectButton";
import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth/session";
import { getViewer } from "@/lib/viewer";
import { connectionState, countConnections, countMutualConnections } from "@/models/connection.model";
import { getPosts, listPostIdsByAuthor } from "@/models/post.model";
import { SKILL_LEVEL_OPTIONS as LEVELS } from "@/lib/constants";
import { fileUrl } from "@/lib/files";
import { formatMonth, periodLabel } from "@/lib/months";
import { profileStrength } from "@/lib/profile-strength";
import { listCredentialSuggestions } from "@/models/certification.model";
import { isOpenToWork } from "@/models/hiring.model";
import { getFullProfile, getGraduateDetails } from "@/models/profile.model";
import { listCatalogueSkills } from "@/models/skill.model";
import { findUserBySlug, type IUser } from "@/models/user.model";
import { isCommunityRole } from "@/lib/constants";
import EvidenceControl from "@/components/profile/EvidenceControl";
import { evidenceByCertification } from "@/models/evidence.model";

// Members see verified profiles; owners and admins also see profiles still waiting for verification.
// Staff accounts (faculty, research reviewers) have no profile.
const visibleProfile = async (slug: string, viewer: IUser | null) => {
    if (!viewer || !isCommunityRole(viewer.role)) return undefined;
    const user = await findUserBySlug(slug);
    if (!user || !isCommunityRole(user.role)) return undefined;
    const isOwner = viewer.id === user.id;
    const isActiveAdmin = viewer.role === "admin" && viewer.status === "active";
    if (user.status !== "active" && !isOwner && !isActiveAdmin) return undefined;
    return { user, isOwner };
}

export const generateMetadata = async ({ params }: { params: { slug: string } }): Promise<Metadata> => {
    const found = await visibleProfile(params.slug, await getCurrentUser());
    return { title: found ? `${found.user.firstName} ${found.user.lastName}` : "Profile" };
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

const ItemIcon = ({ icon: Icon }: { icon: typeof BriefcaseBusiness }) => (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary text-primary">
        <Icon className="h-5 w-5" aria-hidden="true" />
    </div>
);

export default async function ProfilePage({ params }: { params: { slug: string } }) {
    const viewer = await getViewer();
    const found = await visibleProfile(params.slug, viewer);
    if (!found) return <NotFoundCard />;

    const { user, isOwner } = found;
    const isAlumni = user.role === "alumni";
    const bothAlumni = isAlumni && viewer.role === "alumni";
    const [
        profile, evidence, connections, mutual, recentPostIds, graduateDetails,
        connection, canMsg, openToWork, catalogueSkills, credentialSuggestions,
    ] = await Promise.all([
        getFullProfile({ id: user.id, role: user.role }),
        evidenceByCertification(user.id),
        isAlumni ? countConnections(user.id) : Promise.resolve(0),
        bothAlumni && !isOwner ? countMutualConnections(viewer.id, user.id) : Promise.resolve(0),
        listPostIdsByAuthor(user.id, 3),
        isAlumni && isOwner ? getGraduateDetails(user.id) : Promise.resolve(undefined),
        !isOwner && bothAlumni && user.status === "active" ? connectionState(viewer.id, user.id) : Promise.resolve(undefined),
        !isOwner && !bothAlumni ? canMessage(viewer, user) : Promise.resolve(false),
        isAlumni && (viewer.role === "employer" || isOwner) ? isOpenToWork(user.id) : Promise.resolve(false),
        isAlumni && isOwner ? listCatalogueSkills() : Promise.resolve([]),
        isAlumni && isOwner ? listCredentialSuggestions() : Promise.resolve([]),
    ]);
    const recentPosts = recentPostIds.length > 0 ? await getPosts(recentPostIds, viewer.id) : [];
    const photoUrl = fileUrl(profile.photoFileId), bannerUrl = fileUrl(profile.bannerFileId);
    const name = `${user.firstName} ${user.lastName}`;
    const strength = isOwner && user.role !== "admin" ? profileStrength(user.role, profile) : undefined;
    // private: only the owner sees their career goal (in Career preferences)
    const careerGoal = graduateDetails?.careerGoal;

    return (
        <div className="space-y-6">
            {/* who this is: a white card with the photo, name and key facts; the cover image, if any, sits above */}
            <section aria-label="Profile summary" className="overflow-hidden rounded-2xl border bg-card">
                {bannerUrl && (
                    <div className="relative h-32 w-full sm:h-44">
                        {/* eslint-disable-next-line @next/next/no-img-element -- served as uploaded; the top of the page, so fetched first */}
                        <img src={bannerUrl} alt="" fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                    </div>
                )}
                <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-6">
                    <div className="relative w-fit shrink-0">
                        <UserAvatar firstName={user.firstName} lastName={user.lastName} photoUrl={photoUrl} className="h-24 w-24 sm:h-28 sm:w-28" />
                        {isOwner && <div className="absolute -bottom-2 -right-2 rounded-lg border bg-card shadow-sm"><ImageEditor kind="photo" currentUrl={photoUrl} /></div>}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h1 className="flex flex-wrap items-center gap-2 page-title">
                                    {name}
                                    {user.status === "active"
                                        ? <BadgeCheck className="h-5 w-5 text-primary" aria-label="Verified by career services" />
                                        : <Badge variant="secondary">Not verified yet</Badge>}
                                </h1>
                                {profile.headline && <p className="mt-1 text-base text-foreground/80">{profile.headline}</p>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {isOwner && (
                                    <>
                                        <div className="rounded-lg border"><ImageEditor kind="banner" currentUrl={bannerUrl} /></div>
                                        <div className="rounded-lg border"><IntroEditor intro={{ firstName: user.firstName, lastName: user.lastName, headline: profile.headline, location: profile.location }} /></div>
                                    </>
                                )}
                                {!isOwner && bothAlumni && user.status === "active" && connection && (
                                    <ConnectButton targetId={user.id} connection={connection} canConnect={viewer.status === "active"} size="default" />
                                )}
                                {!isOwner && !bothAlumni && canMsg && (
                                    <Button asChild>
                                        <Link href={`/messaging/new?to=${user.id}`}><MessageSquareText className="mr-1.5 h-4 w-4" aria-hidden="true" />Message</Link>
                                    </Button>
                                )}
                                {!isOwner && viewer.role !== "admin" && user.role !== "admin" && (
                                    <ReportButton target="user" id={user.id} label={`Report ${user.firstName} ${user.lastName}'s profile`} />
                                )}
                            </div>
                        </div>
                        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                            {profile.alumni && (
                                <li className="flex items-center gap-1.5"><GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />{profile.alumni.program}, class of {profile.alumni.gradYear}</li>
                            )}
                            {profile.alumni?.school && (
                                <li className="flex items-center gap-1.5"><School className="h-4 w-4 shrink-0" aria-hidden="true" />{profile.alumni.school}</li>
                            )}
                            {profile.employer && (
                                <li className="flex items-center gap-1.5"><Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />{profile.employer.contactTitle} at {profile.employer.orgName}</li>
                            )}
                            {profile.location && (
                                <li className="flex items-center gap-1.5"><MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />{profile.location}</li>
                            )}
                        </ul>
                        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                            {isAlumni && (
                                <span>
                                    {isOwner
                                        ? <Link href="/network" className="font-medium text-primary underline-offset-2 hover:underline">{connections} connection{connections === 1 ? "" : "s"}</Link>
                                        : <span className="font-medium text-primary">{connections} connection{connections === 1 ? "" : "s"}</span>}
                                    {mutual > 0 && <span className="text-muted-foreground"> · {mutual} mutual</span>}
                                </span>
                            )}
                            {/* employers (and the graduate themself) see that this graduate welcomes invitations */}
                            {openToWork && (
                                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">Open to opportunities</span>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            {/* main column: the story */}
            <div className="min-w-0 space-y-6">
                {/* about */}
                {(profile.about || isOwner) && (
                    <ProfileSection id="about" title="About" actions={isOwner && <AboutEditor about={profile.about} />}>
                        {profile.about
                            ? <p className="whitespace-pre-line text-sm leading-relaxed">{profile.about}</p>
                            : <Empty>Write a few lines about your strengths, the work you enjoy and what you are looking for.</Empty>}
                    </ProfileSection>
                )}

                {/* activity: latest posts */}
                {(recentPosts.length > 0 || isOwner) && (
                    <ProfileSection id="activity" title="Activity"
                        actions={recentPosts.length > 0 && <Link href={`/u/${user.slug}/activity`} className="text-sm font-semibold text-primary underline-offset-2 hover:underline">Show all posts</Link>}>
                        {recentPosts.length > 0 ? (
                            <div className="space-y-3">
                                {recentPosts.map((post) => <div key={post.id}><PostCard post={post} viewer={viewer} /></div>)}
                            </div>
                        ) : (
                            <Empty>Your posts will show here. <Link href="/feed" className="font-semibold text-primary underline-offset-2 hover:underline">Share an update</Link></Empty>
                        )}
                    </ProfileSection>
                )}

                {/* organization (employers) */}
                {profile.employer && (
                    <ProfileSection id="organization" title="Organization" actions={isOwner && <OrganizationEditor org={profile.employer} />}>
                        <div className="flex gap-3">
                            <ItemIcon icon={Building2} />
                            <div className="min-w-0 text-sm">
                                <h3 className="text-base font-semibold">{profile.employer.orgName}</h3>
                                <p>{profile.employer.industry} · {profile.employer.region}</p>
                                {profile.employer.website && (
                                    <a href={profile.employer.website} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 break-all font-medium text-primary underline-offset-2 hover:underline">
                                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />{profile.employer.website}
                                    </a>
                                )}
                                {profile.employer.about && <p className="mt-2 whitespace-pre-line">{profile.employer.about}</p>}
                            </div>
                        </div>
                    </ProfileSection>
                )}

                {/* experience */}
                {isAlumni && (profile.experience.length > 0 || isOwner) && (
                    <ProfileSection id="experience" title="Experience" actions={isOwner && <ExperienceEditor />}>
                        {profile.experience.length > 0 ? (
                            <ol className="space-y-6 border-l-2 border-border pl-6">
                                {profile.experience.map((job) => (
                                    <li key={job.id} className="relative flex gap-3">
                                        <span className={`absolute -left-[1.95rem] top-1 h-3.5 w-3.5 rounded-full ring-4 ring-card ${job.endMonth ? "bg-border" : "bg-primary"}`} aria-hidden="true" />
                                        <div className="min-w-0 flex-1 text-sm">
                                            <h3 className="text-base font-semibold leading-snug">{job.title}</h3>
                                            <p>{job.company} · {job.employmentType}</p>
                                            <p className="text-muted-foreground">{periodLabel(job.startMonth, job.endMonth)}</p>
                                            {job.location && <p className="text-muted-foreground">{job.location}</p>}
                                            <Badge variant="secondary" className="mt-1.5 font-normal">{job.careerArea}</Badge>
                                            {job.description && <p className="mt-2 whitespace-pre-line">{job.description}</p>}
                                        </div>
                                        {isOwner && <ExperienceEditor item={job} />}
                                    </li>
                                ))}
                            </ol>
                        ) : profile.noExperience ? (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Empty>You said you have no work experience yet. Add your OJT or first job when you have one.</Empty>
                                <NoneYetButton section="experience" none />
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <Empty>Add your jobs, OJT and internships. Jobs that ask for experience count only work in their own career area.</Empty>
                                <NoneYetButton section="experience" none={false} />
                            </div>
                        )}
                    </ProfileSection>
                )}

                {/* education */}
                {isAlumni && (
                    <ProfileSection id="education" title="Education" actions={isOwner && <EducationEditor />}>
                        <ul className="divide-y">
                            {profile.alumni && (
                                <li className="flex gap-3 pb-3">
                                    <ItemIcon icon={GraduationCap} />
                                    <div className="min-w-0 flex-1 text-sm">
                                        <h3 className="text-base font-semibold">{profile.alumni.school || "School not given"}</h3>
                                        <p>{profile.alumni.program}</p>
                                        <p className="text-muted-foreground">Graduated {profile.alumni.gradYear}</p>
                                        {user.status === "active" && (
                                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-met"><BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />Verified by career services</p>
                                        )}
                                    </div>
                                </li>
                            )}
                            {profile.education.map((school) => (
                                <li key={school.id} className="flex gap-3 py-3 last:pb-0">
                                    <ItemIcon icon={GraduationCap} />
                                    <div className="min-w-0 flex-1 text-sm">
                                        <h3 className="text-base font-semibold">{school.school}</h3>
                                        <p>{school.degree}{school.field && `, ${school.field}`}</p>
                                        {(school.startYear || school.endYear) && (
                                            <p className="text-muted-foreground">{[school.startYear, school.endYear].filter(Boolean).join(" – ")}</p>
                                        )}
                                        {school.description && <p className="mt-2 whitespace-pre-line">{school.description}</p>}
                                    </div>
                                    {isOwner && <EducationEditor item={school} />}
                                </li>
                            ))}
                        </ul>
                    </ProfileSection>
                )}

                {/* projects */}
                {isAlumni && (profile.projects.length > 0 || isOwner) && (
                    <ProfileSection id="projects" title="Projects" actions={isOwner && <ProjectEditor />}>
                        {profile.projects.length > 0 ? (
                            <ul className="divide-y">
                                {profile.projects.map((project) => (
                                    <li key={project.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                                        <ItemIcon icon={FolderKanban} />
                                        <div className="min-w-0 flex-1 text-sm">
                                            <h3 className="text-base font-semibold">{project.title}</h3>
                                            {(project.startMonth || project.endMonth) && (
                                                <p className="text-muted-foreground">{[project.startMonth, project.endMonth].filter((m): m is string => !!m).map(formatMonth).join(" – ")}</p>
                                            )}
                                            {project.description && <p className="mt-1 whitespace-pre-line">{project.description}</p>}
                                            {project.url && <a href={project.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">View project</a>}
                                        </div>
                                        {isOwner && <ProjectEditor item={project} />}
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <Empty>Show your capstone, thesis or work projects.</Empty>
                        )}
                    </ProfileSection>
                )}

            </div>

            {/* side column: what they can do, and the owner's tools */}
            <aside aria-label="More about this profile" className="space-y-6">
                {/* skills */}
                {isAlumni && (profile.skills.length > 0 || isOwner) && (
                    <ProfileSection id="skills" title="Skills"
                        actions={isOwner && <AddSkillEditor catalogue={catalogueSkills} owned={profile.skills.map((skill) => skill.id)} />}>
                        {profile.skills.length > 0 ? (
                            <ul className="divide-y">
                                {profile.skills.map((skill) => {
                                    const level = LEVELS.find((l) => l.value === skill.level)!;
                                    return (
                                        <li key={skill.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-baseline justify-between gap-2">
                                                    <h3 className="text-sm font-semibold">{skill.name}</h3>
                                                    <span className="shrink-0 text-xs text-muted-foreground">
                                                        <span className="sr-only">Level: </span>{level.label}
                                                    </span>
                                                </div>
                                                <span className="mt-1.5 grid grid-cols-3 gap-1" aria-hidden="true">
                                                    {[1, 2, 3].map((step) => <span key={step} className={`h-1.5 rounded-full ${step <= skill.level ? "bg-primary" : "bg-muted"}`} />)}
                                                </span>
                                            </div>
                                            {isOwner && <SkillLevelEditor skill={skill} />}
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : (
                            <Empty>Add the skills you have and your level for each. Job matches compare them with what employers ask for.</Empty>
                        )}
                    </ProfileSection>
                )}

                {/* certifications */}
                {isAlumni && (profile.certifications.length > 0 || isOwner) && (
                    <ProfileSection id="certifications" title="Certificates and licences"
                        actions={isOwner && <CertificationEditor suggestions={credentialSuggestions} />}>
                        {profile.certifications.length > 0 ? (
                            <ul className="divide-y">
                                {profile.certifications.map((cert) => (
                                    <li key={cert.id} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                                        <ItemIcon icon={Award} />
                                        <div className="min-w-0 flex-1 text-sm">
                                            <h3 className="text-base font-semibold">{cert.name}</h3>
                                            {cert.issuer && <p>{cert.issuer}</p>}
                                            {(cert.issuedMonth || cert.expiresMonth) && (
                                                <p className="text-muted-foreground">
                                                    {[cert.issuedMonth && `Issued ${formatMonth(cert.issuedMonth)}`, cert.expiresMonth && `Expires ${formatMonth(cert.expiresMonth)}`].filter(Boolean).join(" · ")}
                                                </p>
                                            )}
                                            {cert.credentialRef && <p className="text-muted-foreground">No. {cert.credentialRef}</p>}
                                            {cert.url && <a href={cert.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline-offset-2 hover:underline">Show credential</a>}
                                            {isOwner ? (
                                                <EvidenceControl certificationId={cert.id} name={cert.name} status={evidence.get(cert.id)?.status ?? null}
                                                    note={evidence.get(cert.id)?.reviewNote ?? ""}
                                                    fileUrl={evidence.get(cert.id) ? `/api/evidence/${evidence.get(cert.id)!.fileId}` : null} />
                                            ) : evidence.get(cert.id)?.status === "approved" && (
                                                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-met">
                                                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />Checked by career services
                                                </p>
                                            )}
                                        </div>
                                        {isOwner && <CertificationEditor item={cert} suggestions={credentialSuggestions} />}
                                    </li>
                                ))}
                            </ul>
                        ) : profile.noCertifications ? (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Empty>You said you have no certificates or licences yet.</Empty>
                                <NoneYetButton section="certifications" none />
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <Empty>Add board exam licences, TESDA NCs, civil service eligibility and other certificates. Some jobs require them.</Empty>
                                <NoneYetButton section="certifications" none={false} />
                            </div>
                        )}
                    </ProfileSection>
                )}

                {strength && (
                    <section aria-labelledby="strength-heading" className="rounded-2xl border bg-card p-6">
                        <h2 id="strength-heading" className="text-base font-semibold">Profile checklist</h2>
                        <div className="mt-2 flex items-center gap-3">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={strength.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profile checklist progress">
                                <div className="h-full rounded-full bg-primary" style={{ width: `${strength.percent}%` }} />
                            </div>
                            <span className="tabular text-sm font-semibold">{strength.percent}%</span>
                        </div>
                        <ul className="mt-3 space-y-1.5 text-sm">
                            {strength.items.map((item) => (
                                <li key={item.key} className={`flex items-start gap-2 ${item.done ? "text-muted-foreground line-through" : ""}`}>
                                    {item.done
                                        ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                                        : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                                    <span><span className="sr-only">{item.done ? "Done: " : "To do: "}</span>{item.label}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                {/* career preferences: private */}
                {isAlumni && isOwner && (
                    <ProfileSection id="preferences" title="Career preferences"
                        actions={<PreferencesEditor careerAreas={profile.preferences.careerAreas} regions={profile.preferences.regions} />}>
                        <p className="mb-3 text-xs text-muted-foreground">Only you see this section. It helps rank your job matches.</p>
                        <dl className="space-y-2 text-sm">
                            {careerGoal && <div><dt className="font-medium">Job you are aiming for</dt><dd className="text-muted-foreground">{careerGoal}</dd></div>}
                            <div><dt className="font-medium">Career interests</dt><dd className="text-muted-foreground">{profile.preferences.careerAreas.join(", ") || "None chosen yet"}</dd></div>
                            <div><dt className="font-medium">Where you want to work</dt><dd className="text-muted-foreground">{profile.preferences.regions.join(", ") || "None chosen yet"}</dd></div>
                        </dl>
                    </ProfileSection>
                )}
                <section aria-labelledby="link-heading" className="px-1">
                    <h2 id="link-heading" className="mb-1 text-base font-semibold">{isOwner ? "Your profile link" : "Profile link"}</h2>
                    <CopyLinkButton path={`/u/${user.slug}`} />
                    <p className="mt-2 text-xs text-muted-foreground">Visible to signed-in Skillbridge members.</p>
                </section>
            </aside>
            </div>
        </div>
    );
}
