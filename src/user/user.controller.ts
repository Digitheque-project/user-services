import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { UserService } from './user.service';

import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { estAdministrateur, type JetonAgent } from './jeton-agent';

/**
 * L'empreinte du mot de passe ne sort jamais vers les navigateurs : seule la
 * connexion (auth-service, jeton interne role SERVICE) la lit, par e-mail.
 * Le changement de mot de passe la relit directement en base.
 */
function sansMotDePasse<T>(valeur: T): T {
  if (!valeur || typeof valeur !== 'object') return valeur;
  const { password: _ignore, ...reste } = valeur as Record<string, unknown>;
  return reste as T;
}

function appelInterne(req: { user?: { role?: string }; headers?: Record<string, unknown> }): boolean {
  return req.user?.role === 'SERVICE' || (!req.user && !!req.headers?.['x-api-key']);
}

@ApiBearerAuth('access-token')
@ApiTags('Users')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  @ApiOperation({
    summary: 'Créer un utilisateur',
  })
  @ApiBody({ type: CreateUserDto })
  async create(@Body() dto: CreateUserDto) {
    return sansMotDePasse(await this.userService.create(dto));
  }

  @Get()
  @ApiOperation({
    summary: 'Lister les utilisateurs',
  })
  async findAll(
    @Query('search') search?: string,
    @Query('roleId') roleId?: string,
    @Query('serviceId') serviceId?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const users = await this.userService.findAll({
      search,
      roleId,
      serviceId,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
    return { users, total: users.length };
  }

  @Get('by-email/:email')
  @ApiOperation({
    summary: 'Trouver un utilisateur par email',
  })
  async findByEmail(
    @Param('email') email: string,
    @Req() req: { user?: { role?: string }; headers?: Record<string, unknown> },
  ) {
    const user = await this.userService.findByEmail(email);
    return appelInterne(req) ? user : sansMotDePasse(user);
  }

  @Get('chu/:chuId')
  @ApiOperation({
    summary: 'Lister les utilisateurs d\'un CHU',
  })
  findByChu(@Param('chuId') chuId: string) {
    return this.userService.findByChu(chuId);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Afficher un utilisateur',
  })
  async findOne(@Param('id') id: string) {
    return sansMotDePasse(await this.userService.findOne(id));
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Modifier un utilisateur',
  })
  @ApiBody({
    type: UpdateUserDto,
  })
  @ApiResponse({
    status: 200,
    description: 'Utilisateur mis à jour avec succès',
  })
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return sansMotDePasse(await this.userService.update(id, dto));
  }

  @Patch(':id/password')
  @ApiOperation({
    summary: 'Modifier le mot de passe d\'un utilisateur',
  })
  @ApiBody({
    type: ChangePasswordDto,
  })
  @ApiResponse({
    status: 200,
    description: 'Mot de passe mis à jour',
  })
  async changePassword(@Param('id') id: string, @Body() dto: ChangePasswordDto, @Req() req: { user?: JetonAgent }) {
    // Réinitialisation sans l'ancien mot de passe : administrateurs (ou clé
    // interne) uniquement. Un agent change le sien par PATCH /users/moi/mot-de-passe.
    if (req.user && !estAdministrateur(req.user)) {
      throw new ForbiddenException('Réservé aux administrateurs : utilisez « Modifier mon mot de passe »');
    }
    return sansMotDePasse(await this.userService.changePassword(id, dto));
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Supprimer un utilisateur',
  })
  remove(@Param('id') id: string) {
    return this.userService.remove(id);
  }
}
