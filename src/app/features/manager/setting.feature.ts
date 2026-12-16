import { Injectable } from "@nestjs/common";
import { UpdateCompanyAuthPasswordContext, UpdateCompanyBasicInfoContext, UpdateCompanyBusinessCardContext, UpdateManagerInfoContext, UpdateCardDesignContext } from "src/app/context/company.context";
import { CompanyRepo } from "src/app/repo/company_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { CompanyInfoDtm } from "src/core/domain/dtms/company_info.dtm";
import { CompanyModel } from "src/core/domain/models/company.model";
import { R2Service } from "src/core/services/r2.service";
import * as fs from 'fs';
import { contrastOn, normalizeCardDesign, normalizeUrl, toFlutterColor } from "src/core/domain/card/card_design";
import { AccountRepo } from "src/app/repo/account_repo";
import { UserRepo } from "src/app/repo/user_repo";
import { UserModel } from "src/core/domain/models/user.model";
import { AuthentificationService } from "src/core/services/authenfication.service";

@Injectable()
export class SettingFeature {


    constructor(
        private readonly companyRepo : CompanyRepo,
        private readonly r2Service: R2Service,
        private readonly userRepo : UserRepo,
        private readonly authentificationService: AuthentificationService,
    ){}


    async companyInfo(accountDtm : AccountDtm) : Promise<ApiResponse<CompanyInfoDtm>> {
        const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);

        if(company == null)
        {
            return ApiResponseUtil.error('','Company not found .', 'not_found');
        }

        return ApiResponseUtil.ok(CompanyInfoDtm.fromCompanyInfoDtm(company),'','Company informations 🎉 .');
    }


    async updateCompanyLogo(accountDtm : AccountDtm, file: Express.Multer.File) : Promise<ApiResponse<string>> {
        try{

            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if(company == null)
            {
                return ApiResponseUtil.error('','Company not found .', 'not_found');
            }

            const buffer = fs.readFileSync(file.path);
            const folder = "maaleek/companies/logos";

            const link = await this.r2Service.uploadFile(
                file.filename,
                buffer,
                file.mimetype,
                folder
            );

            if (company.logo &&  company.logo.trim() !== "" &&  company.logo !== `${folder}/${file.filename}`) {
                await this.r2Service.deleteFile(company.logo);
            }

            company.logo = `${folder}/${file.filename}`;
            await this.companyRepo.save(company);

            return ApiResponseUtil.ok('','Logo mis à jour 🎉 .','Votre logo a été mis à jour .');


        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }


    /** Logo dédié au verso de la carte (ex. version blanche sur un verso coloré). */
    async updateCompanyBackLogo(accountDtm : AccountDtm, file: Express.Multer.File) : Promise<ApiResponse<string>> {
        try {
            if (!file) return ApiResponseUtil.error('Fichier manquant', 'Merci de choisir une image .', 'bad_request');
            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if (company == null) return ApiResponseUtil.error('', 'Company not found .', 'not_found');

            const folder = "maaleek/companies/back-logos";
            const path = `${folder}/${file.filename}`;
            await this.r2Service.uploadFile(file.filename, fs.readFileSync(file.path), file.mimetype, folder);

            const previous = company.back_logo;
            company.back_logo = path;
            await this.companyRepo.save(company);
            if (previous && previous.trim() !== '' && previous !== path) {
                await this.r2Service.deleteFile(previous).catch(() => undefined);
            }
            return ApiResponseUtil.ok(path, 'Logo du verso mis à jour 🎉 .', 'Le logo du verso de vos cartes a été mis à jour .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /** Retire le logo du verso : le logo principal reprend sa place. */
    async removeCompanyBackLogo(accountDtm : AccountDtm) : Promise<ApiResponse<string>> {
        try {
            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if (company == null) return ApiResponseUtil.error('', 'Company not found .', 'not_found');
            const previous = company.back_logo;
            company.back_logo = null;
            await this.companyRepo.save(company);
            if (previous && previous.trim() !== '') {
                await this.r2Service.deleteFile(previous).catch(() => undefined);
            }
            return ApiResponseUtil.ok('', 'Logo du verso retiré .', 'Le logo principal est de nouveau utilisé au verso .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async updateCompanyConfig(accountDtm : AccountDtm, context : UpdateCompanyBusinessCardContext) : Promise<ApiResponse<CompanyInfoDtm>> {
        try {
            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if(company == null)
            {
                return ApiResponseUtil.error('','Company not found .', 'not_found');
            }

            company.front_text_color = context.front_text_color;
            company.back_text_color = context.back_text_color;
            company.front_background_color = context.front_background_color;
            company.back_background_color = context.back_background_color;
            company.slogan = context.slogan;

            await this.companyRepo.save(company);

            return ApiResponseUtil.ok(CompanyInfoDtm.fromCompanyInfoDtm(company),'','Company informations 🎉 .');


        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }

    }

    /**
     * Enregistre en une fois l'éditeur de carte (identité, charte, papier, logo, pub 5 s).
     * Les couleurs historiques restent alimentées pour l'application mobile :
     * recto = fond/texte choisis, verso = couleur principale + texte contrasté.
     */
    async updateCardDesign(accountDtm : AccountDtm, context : UpdateCardDesignContext) : Promise<ApiResponse<CompanyInfoDtm>> {
        try {
            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if(company == null)
            {
                return ApiResponseUtil.error('','Company not found .', 'not_found');
            }

            const primary = toFlutterColor(context.primary_color)!;
            company.name = context.company_name.trim();
            company.slogan = context.slogan.trim();
            company.address = context.company_address.trim();
            company.website = normalizeUrl(context.website) || null;
            company.linkedin = (context.linkedin ?? '').trim().slice(0, 255) || null;
            company.front_background_color = toFlutterColor(context.background_color)!;
            company.front_text_color = toFlutterColor(context.text_color)!;
            company.back_background_color = primary;
            company.back_text_color = contrastOn(primary);
            company.card_design = normalizeCardDesign({
                template: context.template,
                accent_color: context.accent_color,
                font: context.font,
                paper: context.paper,
                logo_icon: context.logo_icon,
                logo_scale: context.logo_scale,
                logo_animation: context.logo_animation,
                promo: {
                    enabled: context.promo_enabled,
                    title: context.promo_title,
                    message: context.promo_message,
                    cta_label: context.promo_cta_label,
                    cta_url: context.promo_cta_url,
                },
            });

            const saved = await this.companyRepo.save(company);
            return ApiResponseUtil.ok(CompanyInfoDtm.fromCompanyInfoDtm(saved),'','Carte de visite enregistrée 🎉 .');
        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async updateManagerInfo(accountDtm : AccountDtm, context : UpdateManagerInfoContext) : Promise<ApiResponse<CompanyInfoDtm>> {
        try{

            let company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if(company == null)
            {
                return ApiResponseUtil.error('','Company not found .', 'not_found');
            }

            const user : UserModel | null = await this.userRepo.findById(accountDtm.user.id);

            if(user && user.id !== company.account.user.id)
            {
                return ApiResponseUtil.error('','Manager email is already in use .', 'conflict');
            }


            if(user != null)
            {
                user.name = context.manager_name;
                user.surname = context.manager_surname;
                user.email = context.manager_email;
                user.civility = context.manager_civility ;
                await this.userRepo.save(user);
            }

            company = await this.companyRepo.findByAccount(accountDtm.id) as CompanyModel;

            return ApiResponseUtil.ok(CompanyInfoDtm.fromCompanyInfoDtm(company),'','Informations mises à jour 🎉 .');

        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async updateCompanyBasicInfo(accountDtm : AccountDtm, context : UpdateCompanyBasicInfoContext) : Promise<ApiResponse<CompanyInfoDtm>> {
        try{
            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if(company == null)
            {
                return ApiResponseUtil.error('','Company not found .', 'not_found');
            }

            company.name = context.company_name;
            company.address = context.company_address;

            await this.companyRepo.save(company);

            return ApiResponseUtil.ok(CompanyInfoDtm.fromCompanyInfoDtm(company),'','Informations mises à jour 🎉 .');

        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async updateCompanyAuthPassword(accountDtm : AccountDtm, context : UpdateCompanyAuthPasswordContext) : Promise<ApiResponse<string>> {
        try{
            const company : CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);
            if(company == null)
            {
                return ApiResponseUtil.error('','Company not found .', 'not_found');
            }


           
            const isValid = await this.authentificationService.comparePassword(context.current_password, company.password);


            if(!isValid)
            {
                return ApiResponseUtil.error('','Current password is not valid .', 'conflict');
            }

            company.password = await this.authentificationService.hashPassword(context.new_password);

            await this.companyRepo.save(company);

            return ApiResponseUtil.ok('','Password mis à jour 🎉 .','Votre mot de passe a été mis à jour .');

        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }
}